"use client";

import { useActionState } from "react";
import { ChatBubbleBottomCenterTextIcon, UserCircleIcon } from "@heroicons/react/24/outline";
import { saveTestimonial } from "@/modules/website/testimonial-actions";
import { Button, ButtonLink, Card, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { FormStatus } from "@/components/form-status";
import { ImageInput } from "@/components/image-input";

export type TestimonialData = { id: number; name: string; location: string | null; message: string; rating: number; givenOn: string; photo: string | null; isActive: boolean };

const STARS = [5, 4, 3, 2, 1].map((n) => ({ n, label: `${"★".repeat(n)}${"☆".repeat(5 - n)} (${n})` }));

export function TestimonialForm({ testimonial, today }: { testimonial?: TestimonialData; today: string }) {
  const [state, action, pending] = useActionState(saveTestimonial.bind(null, testimonial?.id ?? null), undefined);
  const e = state?.errors;
  return (
    <form action={action} className="space-y-6">
      <FormStatus state={state} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card icon={ChatBubbleBottomCenterTextIcon} title="Testimonial" description="What a happy customer said about you." className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer name" htmlFor="name" required error={e?.name}>
              <Input id="name" name="name" required maxLength={120} defaultValue={testimonial?.name} />
            </Field>
            <Field label="Place / organisation" htmlFor="location" error={e?.location}>
              <Input id="location" name="location" maxLength={120} placeholder="Chennai, or ABC School" defaultValue={testimonial?.location ?? ""} />
            </Field>
            <Field label="What they said" htmlFor="message" required error={e?.message} className="sm:col-span-2">
              <Textarea id="message" name="message" rows={4} required maxLength={1000} defaultValue={testimonial?.message} />
            </Field>
            <Field label="Rating" htmlFor="rating" required error={e?.rating}>
              <Select id="rating" name="rating" defaultValue={testimonial?.rating ?? 5}>
                {STARS.map((s) => (
                  <option key={s.n} value={s.n}>{s.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Date" htmlFor="givenOn" error={e?.givenOn}>
              <Input id="givenOn" name="givenOn" type="date" max={today} defaultValue={testimonial ? testimonial.givenOn : today} />
            </Field>
          </div>
        </Card>
        <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card title="Status">
            <Checkbox name="isActive" label="Show on website" help="Hidden testimonials stay saved." defaultChecked={testimonial?.isActive ?? true} />
          </Card>
          <Card icon={UserCircleIcon} title="Photo">
            <ImageInput name="photo" current={testimonial?.photo} />
            <p className="mt-2 text-sm text-gray-500">Optional — a square photo of the customer, up to 2 MB.</p>
            {e?.photo && <p className="mt-2 text-sm text-red-600">{e.photo[0]}</p>}
          </Card>
        </div>
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : testimonial ? "Save changes" : "Create"}</Button>
        <ButtonLink href="/admin/testimonials" variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
