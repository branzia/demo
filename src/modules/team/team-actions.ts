"use server";

import { DEMO_LOCKED, isDemoAdmin } from "@/lib/demo";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { destroyAllSessions } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/tokens";
import { requireAdmin } from "./access";
import { isPermission } from "./permissions";
import { passwordRule, type FormState } from "./schemas";

const fieldErrors = (e: z.ZodError) => z.flattenError(e).fieldErrors as Record<string, string[]>;

// ───────────── Roles ─────────────

const RoleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name").max(60),
});

export async function saveRole(roleId: number | null, _s: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("team.edit");
  const parsed = RoleSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const existing = roleId ? await db.role.findUnique({ where: { id: roleId } }) : null;
  if (roleId && !existing) return { error: "Role not found." };
  if (existing?.isOwner) return { error: "The Owner role always has every permission and can't be changed." };

  const clash = await db.role.findFirst({ where: { name: parsed.data.name, NOT: roleId ? { id: roleId } : undefined } });
  if (clash) return { errors: { name: ["A role with this name already exists"] } };

  const permissions = formData.getAll("permissions").map(String).filter(isPermission);
  // "edit" or "delete" without "view" makes no sense: add view automatically.
  for (const p of [...permissions]) {
    const view = `${p.split(".")[0]}.view`;
    if (!p.endsWith(".view") && isPermission(view) && !permissions.includes(view)) permissions.push(view);
  }

  if (existing) {
    await db.role.update({ where: { id: existing.id }, data: { name: parsed.data.name, permissions } });
  } else {
    await db.role.create({ data: { name: parsed.data.name, permissions } });
  }
  revalidatePath("/admin", "layout");
  redirect("/admin/team/roles");
}

export async function deleteRole(roleId: number): Promise<FormState> {
  await requireAdmin("team.delete");
  const role = await db.role.findUnique({ where: { id: roleId }, include: { _count: { select: { admins: true } } } });
  if (!role) return { error: "Role not found." };
  if (role.isOwner) return { error: "The Owner role can't be deleted." };
  if (role._count.admins > 0) return { error: `Move the ${role._count.admins} admin(s) with this role to another role first.` };

  await db.role.delete({ where: { id: roleId } });
  revalidatePath("/admin/team/roles");
  redirect("/admin/team/roles");
}

// ───────────── Admins ─────────────

const AdminSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(120),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone: z.string().trim().max(15).optional().transform((v) => v || null),
  roleId: z.coerce.number().int().positive("Choose a role"),
  isActive: z.preprocess((v) => v === "on", z.boolean()),
  password: z.string().optional(),
});

export async function saveAdmin(adminId: number | null, _s: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin("team.edit");
  const parsed = AdminSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const data = parsed.data;

  const target = adminId ? await db.admin.findUnique({ where: { id: adminId }, include: { role: true } }) : null;
  if (adminId && !target) return { error: "Admin not found." };

  const role = await db.role.findUnique({ where: { id: data.roleId } });
  if (!role) return { errors: { roleId: ["Choose a role"] } };

  // Only Owners can create Owners or change an Owner.
  if ((role.isOwner || target?.role.isOwner) && !me.role.isOwner) {
    return { error: "Only an Owner can give the Owner role or change an Owner." };
  }

  // The shared demo login keeps its email, password, role and access.
  if (target && isDemoAdmin(target.email)) {
    if (data.email !== target.email || data.password || !data.isActive || data.roleId !== target.roleId) return { error: DEMO_LOCKED };
  }

  if (target?.id === me.id) {
    if (!data.isActive) return { errors: { isActive: ["You can't switch off your own account"] } };
    if (me.role.isOwner && !role.isOwner) return { errors: { roleId: ["You can't remove your own Owner role"] } };
  }

  // Never leave the shop without an active Owner.
  if (target?.role.isOwner && (!role.isOwner || !data.isActive)) {
    const owners = await db.admin.count({ where: { isActive: true, role: { isOwner: true } } });
    if (owners <= 1) return { error: "This is the last active Owner. Make someone else an Owner first." };
  }

  const clash = await db.admin.findFirst({ where: { email: data.email, NOT: adminId ? { id: adminId } : undefined } });
  if (clash) return { errors: { email: ["Another admin already uses this email"] } };

  let passwordHash: string | undefined;
  if (data.password || !target) {
    const pw = passwordRule.safeParse(data.password ?? "");
    if (!pw.success) return { errors: { password: [pw.error.issues[0].message] } };
    passwordHash = await hashPassword(pw.data);
  }

  const values = { name: data.name, email: data.email, phone: data.phone, roleId: role.id, isActive: data.isActive };

  if (target) {
    await db.admin.update({ where: { id: target.id }, data: { ...values, ...(passwordHash && { passwordHash }) } });
    // Sign them out everywhere when switched off or their password was reset.
    if ((!data.isActive || passwordHash) && target.id !== me.id) await destroyAllSessions("ADMIN", target.id);
  } else {
    await db.admin.create({ data: { ...values, passwordHash: passwordHash! } });
  }

  revalidatePath("/admin/team/users");
  redirect("/admin/team/users");
}

export async function deleteAdmin(adminId: number): Promise<FormState> {
  const me = await requireAdmin("team.delete");
  const target = await db.admin.findUnique({ where: { id: adminId }, include: { role: true } });
  if (!target) return { error: "Admin not found." };
  if (target.id === me.id) return { error: "You can't delete your own account." };
  if (isDemoAdmin(target.email)) return { error: DEMO_LOCKED };
  if (target.role.isOwner) {
    if (!me.role.isOwner) return { error: "Only an Owner can delete an Owner." };
    const owners = await db.admin.count({ where: { isActive: true, role: { isOwner: true } } });
    if (owners <= 1 && target.isActive) return { error: "This is the last active Owner." };
  }

  await db.admin.delete({ where: { id: adminId } });
  revalidatePath("/admin/team/users");
  redirect("/admin/team/users");
}
