"use client";

import { useEffect, useState } from "react";
import { courierOptions } from "@/modules/shipping/admin-actions";
import { Field, Input, Select } from "@/components/ui";

/**
 * Parcel size and courier choice inside the "Book courier" modal. The courier list is
 * fetched for the order's pincode and updated when the weight changes.
 */
export function CourierPicker({ orderId, parcel }: { orderId: number; parcel: { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number } }) {
  const [weight, setWeight] = useState(parcel.weightGrams);
  const [state, setState] = useState<{ loading: boolean; options: { id: string; label: string }[]; error?: string }>({ loading: true, options: [] });

  useEffect(() => {
    let live = true;
    courierOptions(orderId, weight)
      .then((r) => live && setState({ loading: false, ...r }))
      .catch(() => live && setState({ loading: false, options: [], error: "Courier list isn’t available right now." }));
    return () => {
      live = false;
    };
  }, [orderId, weight]);

  const sizes = [
    ["weight_grams", "Weight", "g", parcel.weightGrams],
    ["length_cm", "Length", "cm", parcel.lengthCm],
    ["breadth_cm", "Width", "cm", parcel.breadthCm],
    ["height_cm", "Height", "cm", parcel.heightCm],
  ] as const;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {sizes.map(([name, label, unit, value]) => (
          <Field key={name} label={`${label} (${unit})`} htmlFor={`parcel-${name}`} required>
            <Input
              id={`parcel-${name}`}
              name={name}
              type="number"
              min={name === "weight_grams" ? 10 : 1}
              max={name === "weight_grams" ? 100000 : 300}
              step={1}
              required
              defaultValue={value}
              onBlur={
                name === "weight_grams"
                  ? (e) => {
                      const n = Math.round(Number(e.currentTarget.value));
                      if (n >= 10 && n !== weight) {
                        setState((s) => ({ ...s, loading: true }));
                        setWeight(n);
                      }
                    }
                  : undefined
              }
            />
          </Field>
        ))}
      </div>
      <Field
        label="Courier"
        htmlFor="parcel-courier"
        help={
          state.loading
            ? "Fetching couriers for this pincode…"
            : state.options.length
              ? "Prices are what the courier charges the shop."
              : (state.error ?? "No courier list for this pincode right now.") + " The best courier will be chosen automatically."
        }
      >
        <Select id="parcel-courier" name="courier" defaultValue="" disabled={state.loading}>
          <option value="">Best available (chosen automatically)</option>
          {state.options.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </Select>
      </Field>
    </>
  );
}
