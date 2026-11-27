"use client";

import { useActionState } from "react";
import { saveCategory } from "@/modules/catalog/category-actions";
import { PhotoIcon, TagIcon } from "@heroicons/react/24/outline";
import { Button, ButtonLink, Card, Checkbox, Field, Input, Textarea } from "@/components/ui";
import { FormStatus } from "@/components/form-status";
import { ImageInput } from "@/components/image-input";

type CategoryData = {
  id: number;
  name: string;
  slug: string;
  blurb: string | null;
  image: string | null;
  sortOrder: number;
  isActive: boolean;
  nameAlt?: string;
  blurbAlt?: string;
};

export function CategoryForm({ category, secondLanguage }: { category?: CategoryData; secondLanguage: string | null }) {
  const [state, action, pending] = useActionState(saveCategory.bind(null, category?.id ?? null), undefined);
  const e = state?.errors;

  return (
    <form action={action} className="space-y-6">
      <FormStatus state={state} />
      <Card icon={TagIcon} title="Category" description="The name and short description shown in the shop menu.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="name" error={e?.name}>
            <Input id="name" name="name" defaultValue={category?.name} required />
          </Field>
          <Field label="URL slug" htmlFor="slug" help="Leave blank to make one from the name." error={e?.slug}>
            <Input id="slug" name="slug" defaultValue={category?.slug} />
          </Field>
          <Field label="Short description" htmlFor="blurb" className="sm:col-span-2" error={e?.blurb}>
            <Textarea id="blurb" name="blurb" defaultValue={category?.blurb ?? ""} />
          </Field>
          {secondLanguage && (
            <>
              <Field label={`Name (${secondLanguage})`} htmlFor="nameAlt">
                <Input id="nameAlt" name="nameAlt" defaultValue={category?.nameAlt} />
              </Field>
              <Field label={`Short description (${secondLanguage})`} htmlFor="blurbAlt">
                <Input id="blurbAlt" name="blurbAlt" defaultValue={category?.blurbAlt} />
              </Field>
            </>
          )}
          <Field label="Sort order" htmlFor="sortOrder" help="Lower numbers show first." error={e?.sortOrder}>
            <Input id="sortOrder" name="sortOrder" type="number" min={0} defaultValue={category?.sortOrder ?? 0} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox name="isActive" label="Show on the website" defaultChecked={category?.isActive ?? true} />
          </div>
        </div>
      </Card>
      <Card icon={PhotoIcon} title="Image" description="Shown on the home page and as a fallback for products without a photo.">
        <ImageInput name="image" current={category?.image} />
        {e?.image && <p className="mt-2 text-xs text-red-600">{e.image[0]}</p>}
      </Card>
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : category ? "Save changes" : "Create"}</Button>
        <ButtonLink href="/admin/catalog/categories" variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
