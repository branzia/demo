"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import {
  AdjustmentsHorizontalIcon,
  BanknotesIcon,
  BuildingLibraryIcon,
  CubeIcon,
  PhotoIcon,
  ReceiptPercentIcon,
  Squares2X2Icon,
  SquaresPlusIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { PhotoIcon as PhotoSolid, PlusIcon } from "@heroicons/react/20/solid";
import { saveProduct, type ProductInput } from "@/modules/catalog/product-actions";
import { describeVariant, optionCombinations, variantKey } from "@/modules/catalog/pricing";
import type { CustomOption, CustomOptionType, ProductOption, QuantityDiscount, VariantOptions } from "@/modules/catalog/types";
import { AffixInput, Button, ButtonLink, Card, Checkbox, Field, Input, Select, Textarea, cx } from "@/components/ui";
import { FormStatus } from "@/components/form-status";

// Number fields are kept as strings while editing and converted on submit.
type VariantRow = {
  options: VariantOptions;
  sku: string;
  price: string;
  mrp: string;
  stockQty: string;
  weightGrams: string;
  image: string;
  isAvailable: boolean;
};

export type ProductFormData = {
  id: number;
  name: string;
  slug: string;
  categoryId: number;
  description: string;
  nameAlt: string;
  descriptionAlt: string;
  isAvailable: boolean;
  isFeatured: boolean;
  isQuote: boolean;
  requiresShipping: boolean;
  allowsDesign: boolean;
  hsnCode: string;
  gstRate: number | null;
  options: ProductOption[];
  variants: { options: VariantOptions; sku: string | null; price: number | null; mrp: number | null; stockQty: number | null; weightGrams: number | null; image: string | null; isAvailable: boolean }[];
  customOptions: CustomOption[];
  quantityDiscounts: QuantityDiscount[];
  combos: { productId: number; discount: number }[];
  image: string | null;
  gallery: string[];
};

type Props = {
  product?: ProductFormData;
  categories: { id: number; name: string }[];
  attributes: { id: number; name: string; type: CustomOptionType; multiple: boolean; values: string[] }[];
  otherProducts: { id: number; name: string }[];
  secondLanguage: string | null;
  designEnabled: boolean;
};

const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
const num = (s: string) => (s.trim() === "" ? null : Number(s));
const int = (s: string) => (s.trim() === "" ? null : Math.round(Number(s)));
const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

const blankVariant = (options: VariantOptions, from?: VariantRow): VariantRow => ({
  options,
  sku: "",
  price: from?.price ?? "",
  mrp: from?.mrp ?? "",
  stockQty: "",
  weightGrams: from?.weightGrams ?? "",
  image: "",
  isAvailable: true,
});

export function ProductForm({ product, categories, attributes, otherProducts, secondLanguage, designEnabled }: Props) {
  const [state, action, pending] = useActionState(saveProduct.bind(null, product?.id ?? null), undefined);

  const [basics, setBasics] = useState({
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    categoryId: product?.categoryId ?? 0,
    description: product?.description ?? "",
    nameAlt: product?.nameAlt ?? "",
    descriptionAlt: product?.descriptionAlt ?? "",
    hsnCode: product?.hsnCode ?? "",
    gstRate: str(product?.gstRate),
  });
  const [flags, setFlags] = useState({
    isAvailable: product?.isAvailable ?? true,
    isFeatured: product?.isFeatured ?? false,
    isQuote: product?.isQuote ?? false,
    requiresShipping: product?.requiresShipping ?? true,
    allowsDesign: product?.allowsDesign ?? false,
  });
  // Option rows being edited: values are typed as comma-separated text and applied on blur.
  const [optionRows, setOptionRows] = useState(() =>
    (product?.options ?? []).map((o, i) => ({ id: i + 1, name: o.name, valuesText: o.values.join(", ") })),
  );
  const [options, setOptions] = useState<ProductOption[]>(product?.options ?? []);
  const [variants, setVariants] = useState<VariantRow[]>(
    product?.variants.map((v) => ({
      options: v.options, sku: v.sku ?? "", price: str(v.price), mrp: str(v.mrp), stockQty: str(v.stockQty),
      weightGrams: str(v.weightGrams), image: v.image ?? "", isAvailable: v.isAvailable,
    })) ?? [blankVariant({})],
  );
  const [customOptions, setCustomOptions] = useState<CustomOption[]>(product?.customOptions ?? []);
  const [discounts, setDiscounts] = useState<{ minQty: string; percent: string }[]>(
    product?.quantityDiscounts.map((d) => ({ minQty: String(d.minQty), percent: String(d.percent) })) ?? [],
  );
  const [combos, setCombos] = useState<{ productId: number; discount: string }[]>(
    product?.combos.map((c) => ({ productId: c.productId, discount: String(c.discount) })) ?? [],
  );
  const [image, setImage] = useState<string | null>(product?.image ?? null);
  const [gallery, setGallery] = useState<string[]>(product?.gallery ?? []);
  const [newMain, setNewMain] = useState<string | null>(null);

  /** Turn the option rows into options and rebuild the variant list, keeping data for combinations that still exist. */
  function applyOptions(rows = optionRows) {
    const clean = rows
      .map((r) => ({ name: r.name.trim(), values: [...new Set(r.valuesText.split(",").map((v) => v.trim()).filter(Boolean))] }))
      .filter((o) => o.name && o.values.length);
    setOptions(clean);
    const byKey = new Map(variants.map((v) => [variantKey(v.options), v]));
    const first = variants[0];
    setVariants(optionCombinations(clean).slice(0, 500).map((combo) => byKey.get(variantKey(combo)) ?? blankVariant(combo, first)));
  }

  const updateVariant = (i: number, patch: Partial<VariantRow>) => setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const fillDown = (key: "price" | "mrp" | "stockQty" | "weightGrams") => setVariants((vs) => vs.map((v) => ({ ...v, [key]: vs[0][key] })));

  const payload: ProductInput = useMemo(
    () => ({
      ...basics,
      gstRate: num(basics.gstRate),
      ...flags,
      options,
      variants: variants.map((v) => ({
        options: v.options, sku: v.sku.trim() || null, price: num(v.price), mrp: num(v.mrp), stockQty: int(v.stockQty),
        weightGrams: int(v.weightGrams), image: v.image || null, isAvailable: v.isAvailable,
      })),
      customOptions,
      quantityDiscounts: discounts.filter((d) => d.minQty && d.percent).map((d) => ({ minQty: Number(d.minQty), percent: Number(d.percent) })),
      combos: combos.filter((c) => c.productId).map((c) => ({ productId: c.productId, discount: Number(c.discount || 0) })),
      image,
      gallery,
    }),
    [basics, flags, options, variants, customOptions, discounts, combos, image, gallery],
  );

  const photos = [image, ...gallery].filter(Boolean) as string[];
  const hasOptions = options.length > 0;
  const prices = variants.map((v) => num(v.price)).filter((p): p is number => p !== null);
  const previewPrice = flags.isQuote ? "Price on request" : prices.length ? (Math.min(...prices) === Math.max(...prices) ? inr(prices[0]) : `From ${inr(Math.min(...prices))}`) : null;
  const previewImage = newMain ?? photos[0] ?? null;

  return (
    <form action={action}>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <div className="mb-6"><FormStatus state={state} /></div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 space-y-6">
          {/* ───────── Product ───────── */}
          <Card icon={CubeIcon} title="Product" description="The name, category and description customers see.">
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Product name" htmlFor="p-name" required>
                <Input id="p-name" placeholder="e.g. Cotton T-Shirt" value={basics.name} onChange={(e) => setBasics({ ...basics, name: e.target.value })} required />
              </Field>
              <Field label="Category" htmlFor="p-cat" required>
                <Select id="p-cat" value={basics.categoryId || ""} onChange={(e) => setBasics({ ...basics, categoryId: Number(e.target.value) })} required>
                  <option value="" disabled>Choose a category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Description" htmlFor="p-desc" className="sm:col-span-2">
                <Textarea id="p-desc" rows={4} placeholder="Material, size, how long it takes — what helps the customer decide." value={basics.description} onChange={(e) => setBasics({ ...basics, description: e.target.value })} />
              </Field>
              {secondLanguage && (
                <>
                  <Field label={`${secondLanguage} name (optional)`} htmlFor="p-name-alt" help={`Shown when the website is in ${secondLanguage}.`}>
                    <Input id="p-name-alt" value={basics.nameAlt} onChange={(e) => setBasics({ ...basics, nameAlt: e.target.value })} />
                  </Field>
                  <Field label={`${secondLanguage} description (optional)`} htmlFor="p-desc-alt">
                    <Textarea id="p-desc-alt" rows={2} className="min-h-0" value={basics.descriptionAlt} onChange={(e) => setBasics({ ...basics, descriptionAlt: e.target.value })} />
                  </Field>
                </>
              )}
              <Field label="URL slug" htmlFor="p-slug" help="Leave blank to make one from the name.">
                <Input id="p-slug" value={basics.slug} onChange={(e) => setBasics({ ...basics, slug: e.target.value })} />
              </Field>
            </div>
          </Card>

          {/* ───────── Photos ───────── */}
          <Card icon={PhotoIcon} title="Photos" description="A clear photo of the real product sells best. Add more angles below.">
            {photos.length > 0 && (
              <ul className="mb-6 flex flex-wrap gap-3">
                {photos.map((url, i) => (
                  <li key={url} className="w-24">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className={cx("size-24 rounded-lg object-cover", i === 0 ? "ring-2 ring-primary-600" : "ring-1 ring-gray-950/10")} />
                    <div className="mt-1 flex justify-between text-xs">
                      {i === 0 ? (
                        <span className="font-medium text-primary-600">Main</span>
                      ) : (
                        <button type="button" className="text-gray-600 hover:text-primary-600" onClick={() => { setImage(url); setGallery(photos.filter((p) => p !== url)); }}>
                          Make main
                        </button>
                      )}
                      <button
                        type="button"
                        className="text-red-600 hover:underline"
                        onClick={() => {
                          const rest = photos.filter((p) => p !== url);
                          setImage(rest[0] ?? null);
                          setGallery(rest.slice(1));
                          setVariants((vs) => vs.map((v) => (v.image === url ? { ...v, image: "" } : v)));
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="space-y-6">
              <Field label={photos.length ? "Replace main photo" : "Main photo"} htmlFor="mainImage" help="Without one, the category photo is shown.">
                <DropInput id="mainImage" name="mainImage" onPick={(files) => setNewMain(files[0] ? URL.createObjectURL(files[0]) : null)} />
              </Field>
              <Field label="More photos (optional)" htmlFor="galleryFiles" help="Up to 20 — other angles, close-ups, the product in use.">
                <DropInput id="galleryFiles" name="galleryFiles" multiple />
              </Field>
            </div>
          </Card>

          {/* ───────── Options ───────── */}
          <Card
            icon={Squares2X2Icon}
            title="Options"
            description="Only for choices that make a different item with its own price or stock — size, colour, material. Up to 3. Leave empty if the product comes one way."
          >
            <div className="space-y-3">
              {optionRows.map((row) => (
                <div key={row.id} className="grid gap-3 rounded-lg bg-gray-50 p-3 ring-1 ring-gray-950/5 sm:grid-cols-[12rem_1fr_auto]">
                  <Input
                    aria-label="Option name"
                    placeholder="e.g. Size"
                    value={row.name}
                    onChange={(e) => setOptionRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)))}
                    onBlur={() => applyOptions()}
                  />
                  <Input
                    aria-label="Option values"
                    placeholder="Values separated by commas, e.g. S, M, L"
                    value={row.valuesText}
                    onChange={(e) => setOptionRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, valuesText: e.target.value } : r)))}
                    onBlur={() => applyOptions()}
                  />
                  <button
                    type="button"
                    className="grid size-9 place-items-center rounded-lg text-red-600 hover:bg-red-50"
                    aria-label="Remove option"
                    onClick={() => {
                      const next = optionRows.filter((r) => r.id !== row.id);
                      setOptionRows(next);
                      applyOptions(next);
                    }}
                  >
                    <TrashIcon className="size-5" />
                  </button>
                </div>
              ))}
              {optionRows.length < 3 && (
                <Button type="button" variant="secondary" onClick={() => setOptionRows([...optionRows, { id: Date.now(), name: "", valuesText: "" }])}>
                  Add option
                </Button>
              )}
            </div>
          </Card>

          {/* ───────── Pricing & stock ───────── */}
          {hasOptions ? (
            <Card
              icon={BanknotesIcon}
              title="Variants"
              description="One row per combination of the options above. Leave stock empty for made-to-order items; untick “Sold” for combinations you don't offer."
              bodyClassName="p-0"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr className="text-left">
                      <th className="px-3 py-3 ps-6 font-semibold">Variant</th>
                      <th className="px-3 py-3 font-semibold">SKU</th>
                      {(["price", "mrp", "stockQty", "weightGrams"] as const).map((k) => (
                        <th key={k} className="px-3 py-3 font-semibold whitespace-nowrap">
                          {{ price: "Price ₹", mrp: "MRP ₹", stockQty: "Stock", weightGrams: "Weight g" }[k]}
                          {variants.length > 1 && (
                            <button type="button" className="ml-1 text-xs font-medium text-primary-600 hover:underline" title="Copy the first row to all rows" onClick={() => fillDown(k)}>↓ all</button>
                          )}
                        </th>
                      ))}
                      {photos.length > 0 && <th className="px-3 py-3 font-semibold">Photo</th>}
                      <th className="px-3 py-3 pe-6 font-semibold">Sold</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {variants.map((v, i) => (
                      <tr key={variantKey(v.options) || "default"}>
                        <td className="px-3 py-2 ps-6 font-medium whitespace-nowrap">{describeVariant(v.options)}</td>
                        <td className="px-3 py-2"><Input aria-label="SKU" className="w-32" placeholder="Auto" value={v.sku} onChange={(e) => updateVariant(i, { sku: e.target.value })} /></td>
                        <td className="px-3 py-2"><Input aria-label="Price" className="w-24" type="number" min={0} step="any" value={v.price} disabled={flags.isQuote} onChange={(e) => updateVariant(i, { price: e.target.value })} /></td>
                        <td className="px-3 py-2"><Input aria-label="MRP" className="w-24" type="number" min={0} step="any" value={v.mrp} onChange={(e) => updateVariant(i, { mrp: e.target.value })} /></td>
                        <td className="px-3 py-2"><Input aria-label="Stock" className="w-20" type="number" step="1" placeholder="∞" value={v.stockQty} onChange={(e) => updateVariant(i, { stockQty: e.target.value })} /></td>
                        <td className="px-3 py-2"><Input aria-label="Weight in grams" className="w-20" type="number" min={0} step="1" value={v.weightGrams} onChange={(e) => updateVariant(i, { weightGrams: e.target.value })} /></td>
                        {photos.length > 0 && (
                          <td className="px-3 py-2">
                            <Select aria-label="Variant photo" className="w-28" value={v.image} onChange={(e) => updateVariant(i, { image: e.target.value })}>
                              <option value="">Main</option>
                              {photos.map((p, n) => (
                                <option key={p} value={p}>Photo {n + 1}</option>
                              ))}
                            </Select>
                          </td>
                        )}
                        <td className="px-3 py-2 pe-6 text-center">
                          <input type="checkbox" aria-label="Sold" className="size-4 accent-primary-600" checked={v.isAvailable} onChange={(e) => updateVariant(i, { isAvailable: e.target.checked })} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <Card icon={BanknotesIcon} title="Pricing & stock" description="MRP shows as the crossed-out price. Leave stock empty for made-to-order items.">
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="Price" htmlFor="v-price" required={!flags.isQuote}>
                  <AffixInput id="v-price" prefix="₹" type="number" min={0} step="any" placeholder="0.00" disabled={flags.isQuote} value={variants[0]?.price ?? ""} onChange={(e) => updateVariant(0, { price: e.target.value })} />
                </Field>
                <Field label="MRP (optional)" htmlFor="v-mrp">
                  <AffixInput id="v-mrp" prefix="₹" type="number" min={0} step="any" placeholder="—" value={variants[0]?.mrp ?? ""} onChange={(e) => updateVariant(0, { mrp: e.target.value })} />
                </Field>
                <Field label="SKU" htmlFor="v-sku">
                  <Input id="v-sku" placeholder="Created automatically if left blank" value={variants[0]?.sku ?? ""} onChange={(e) => updateVariant(0, { sku: e.target.value })} />
                </Field>
                <Field label="Stock (optional)" htmlFor="v-stock" help="Enter a number to stop orders when it runs out.">
                  <Input id="v-stock" type="number" step="1" placeholder="Not tracked — made to order" value={variants[0]?.stockQty ?? ""} onChange={(e) => updateVariant(0, { stockQty: e.target.value })} />
                </Field>
                <Field label="Packed weight (optional)" htmlFor="v-weight">
                  <AffixInput id="v-weight" suffix="g" type="number" min={0} step="1" value={variants[0]?.weightGrams ?? ""} onChange={(e) => updateVariant(0, { weightGrams: e.target.value })} />
                </Field>
              </div>
            </Card>
          )}

          {/* ───────── Quantity discounts ───────── */}
          <Card icon={ReceiptPercentIcon} title="Quantity discounts" description="Optional. Charge less when a customer orders more — applies to every variant. Example: 10+ → 5% off, 50+ → 10% off.">
            <div className="space-y-3">
              {discounts.map((d, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-gray-600">Buy</span>
                  <Input aria-label="Minimum quantity" className="w-24" type="number" min={2} value={d.minQty} onChange={(e) => setDiscounts(discounts.map((x, j) => (j === i ? { ...x, minQty: e.target.value } : x)))} />
                  <span className="text-gray-600">or more →</span>
                  <AffixInput aria-label="Percent off" className="w-28" suffix="%" type="number" min={0.01} max={90} step="any" value={d.percent} onChange={(e) => setDiscounts(discounts.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} />
                  <span className="text-gray-600">off</span>
                  <button type="button" className="grid size-9 place-items-center rounded-lg text-red-600 hover:bg-red-50" aria-label="Remove tier" onClick={() => setDiscounts(discounts.filter((_, j) => j !== i))}>
                    <TrashIcon className="size-5" />
                  </button>
                </div>
              ))}
              <Button type="button" variant="secondary" onClick={() => setDiscounts([...discounts, { minQty: "", percent: "" }])}>Add a discount tier</Button>
            </div>
          </Card>

          {/* ───────── Custom options ───────── */}
          <CustomOptionsEditor value={customOptions} onChange={setCustomOptions} attributes={attributes} />

          {/* ───────── Combos ───────── */}
          <Card icon={SquaresPlusIcon} title="Frequently bought together" description="Suggest products customers usually buy with this one. The discount comes off the suggested product when both are in the cart.">
            <div className="space-y-3">
              {combos.map((c, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
                  <Select aria-label="Suggested product" className="w-72" value={c.productId || ""} onChange={(e) => setCombos(combos.map((x, j) => (j === i ? { ...x, productId: Number(e.target.value) } : x)))}>
                    <option value="">Choose a product…</option>
                    {otherProducts.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                  <AffixInput aria-label="Discount in rupees" className="w-36" prefix="₹ off" type="number" min={0} step="any" value={c.discount} onChange={(e) => setCombos(combos.map((x, j) => (j === i ? { ...x, discount: e.target.value } : x)))} />
                  <button type="button" className="grid size-9 place-items-center rounded-lg text-red-600 hover:bg-red-50" aria-label="Remove" onClick={() => setCombos(combos.filter((_, j) => j !== i))}>
                    <TrashIcon className="size-5" />
                  </button>
                </div>
              ))}
              <Button type="button" variant="secondary" onClick={() => setCombos([...combos, { productId: 0, discount: "0" }])}>Suggest a product</Button>
            </div>
          </Card>

          {/* ───────── Tax ───────── */}
          <Card icon={BuildingLibraryIcon} title="Tax" description="Optional. Printed on the GST invoice.">
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="HSN / SAC code" htmlFor="p-hsn">
                <Input id="p-hsn" maxLength={8} value={basics.hsnCode} onChange={(e) => setBasics({ ...basics, hsnCode: e.target.value })} />
              </Field>
              <Field label="GST rate" htmlFor="p-gst" help="Prices include GST.">
                <Select id="p-gst" value={basics.gstRate} onChange={(e) => setBasics({ ...basics, gstRate: e.target.value })}>
                  <option value="">Not set</option>
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>{r}%</option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>
        </div>

        {/* ───────── Aside: status + preview ───────── */}
        <aside className="space-y-6 lg:sticky lg:top-24">
          <Card title="Status">
            <div className="space-y-5">
              <Checkbox label="Available to order" help="Untick to show it as currently unavailable." checked={flags.isAvailable} onChange={(e) => setFlags({ ...flags, isAvailable: e.target.checked })} />
              <Checkbox label="Feature on home page" help="Shown in the website's Popular section." checked={flags.isFeatured} onChange={(e) => setFlags({ ...flags, isFeatured: e.target.checked })} />
              <Checkbox label="Price on request" help="No fixed price — the customer sends their details and you quote." checked={flags.isQuote} onChange={(e) => setFlags({ ...flags, isQuote: e.target.checked })} />
              <Checkbox label="Needs delivery" help="Untick for services or digital items — no delivery charge or address." checked={flags.requiresShipping} onChange={(e) => setFlags({ ...flags, requiresShipping: e.target.checked })} />
              {designEnabled && (
                <Checkbox label="Design upload" help="Customers upload their artwork, or ask you to design it." checked={flags.allowsDesign} onChange={(e) => setFlags({ ...flags, allowsDesign: e.target.checked })} />
              )}
            </div>
          </Card>

          <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-950/5">
            <header className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-950">Website preview</h2>
                <p className="text-xs text-gray-500">How customers see this product</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md bg-green-50 px-1.5 py-0.5 text-xs font-medium text-green-700">
                <span className="size-1.5 rounded-full bg-green-500" /> Live
              </span>
            </header>
            <div className="p-4">
              <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-950/5">
                <div className="grid aspect-[4/3] place-items-center bg-gradient-to-br from-primary-50 to-primary-100">
                  {previewImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewImage} alt="" className="size-full object-cover" />
                  ) : (
                    <PhotoSolid className="size-10 text-primary-400" />
                  )}
                </div>
                <div className="p-4">
                  <p className="truncate font-semibold text-gray-950">{basics.name || "Your product"}</p>
                  <p className={cx("text-sm", previewPrice ? "font-semibold text-gray-700" : "italic text-gray-400")}>{previewPrice ?? "Set a price"}</p>
                  <span className="mt-3 block rounded-lg bg-primary-600 py-2 text-center text-sm font-semibold text-white">{flags.isQuote ? "Get a quote" : "Add to cart"}</span>
                </div>
              </div>
              <p className="mt-2 text-center text-[11px] text-gray-400">The website&apos;s own colours and fonts apply on the real page.</p>
            </div>
          </section>
        </aside>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : product ? "Save changes" : "Create"}</Button>
        {!product && (
          <Button type="submit" name="another" value="1" variant="secondary" disabled={pending}>Create &amp; create another</Button>
        )}
        <ButtonLink href="/admin/catalog/products" variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}

/** Dashed drop zone around a file input ("Drag & Drop your files or Browse"). */
function DropInput({ id, name, multiple, onPick }: { id: string; name: string; multiple?: boolean; onPick?: (files: File[]) => void }) {
  const [names, setNames] = useState<string[]>([]);
  return (
    <label htmlFor={id} className="relative flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-950/10 bg-white px-4 py-6 text-center text-sm text-gray-600 shadow-sm transition hover:bg-gray-50">
      <input
        id={id}
        name={name}
        type="file"
        multiple={multiple}
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? []);
          setNames(files.map((f) => f.name));
          onPick?.(files);
        }}
      />
      {names.length ? (
        <span className="font-medium text-gray-950">{names.join(", ")}</span>
      ) : (
        <span>Drag &amp; Drop your files or <span className="font-medium text-primary-600">Browse</span></span>
      )}
    </label>
  );
}

// ───────────────────────── Custom options editor ─────────────────────────

const TYPE_NAMES: Record<CustomOptionType, string> = { select: "Choice list", text: "Short text", textarea: "Long text", date: "Date", file: "File upload" };

function CustomOptionsEditor({
  value,
  onChange,
  attributes,
}: {
  value: CustomOption[];
  onChange: (v: CustomOption[]) => void;
  attributes: Props["attributes"];
}) {
  const update = (i: number, patch: Partial<CustomOption>) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const used = new Set(value.map((c) => c.attributeId).filter(Boolean));

  function addFromAttribute(id: number) {
    const a = attributes.find((x) => x.id === id);
    if (!a) return;
    onChange([
      ...value,
      { source: "attribute", attributeId: a.id, label: a.name, type: a.type, required: false, multiple: a.multiple, price: 0, values: a.values.map((label) => ({ label, price: 0 })) },
    ]);
  }

  return (
    <Card
      icon={AdjustmentsHorizontalIcon}
      title="Custom options"
      description="What customers fill in that doesn't change the item — names to print, a date, their photo, or add-ons like gift wrap with an extra charge."
      bodyClassName="p-0"
    >
      <div className="space-y-4 p-6">
        {value.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center">
            <span className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-primary-50 text-primary-600">
              <AdjustmentsHorizontalIcon className="size-5" />
            </span>
            <p className="text-sm font-medium text-gray-950">No custom options yet</p>
            <p className="text-sm text-gray-500">Skip this if customers don&apos;t need to tell you anything.</p>
          </div>
        ) : (
          value.map((c, i) => (
            <div key={i} className="rounded-xl bg-gray-50 p-4 ring-1 ring-gray-950/5">
              <div className="grid gap-3 sm:grid-cols-[1fr_11rem_auto]">
                <Input aria-label="Question" placeholder="Question shown to the customer" value={c.label} onChange={(e) => update(i, { label: e.target.value })} />
                <Select
                  aria-label="Type"
                  value={c.type}
                  onChange={(e) =>
                    update(i, {
                      type: e.target.value as CustomOptionType,
                      values: e.target.value === "select" && !c.values.length ? [{ label: "", price: 0 }, { label: "", price: 0 }] : c.values,
                    })
                  }
                >
                  {Object.entries(TYPE_NAMES).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </Select>
                <button type="button" className="grid size-9 place-items-center rounded-lg text-red-600 hover:bg-red-50" aria-label="Remove option" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                  <TrashIcon className="size-5" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-5 text-sm">
                <Checkbox label="Required" checked={c.required} onChange={(e) => update(i, { required: e.target.checked })} />
                {c.type === "file" && <Checkbox label="Allow several files" checked={c.multiple} onChange={(e) => update(i, { multiple: e.target.checked })} />}
                {c.type !== "select" && (
                  <label className="flex items-center gap-2 text-gray-700">
                    Extra per unit when filled in
                    <AffixInput aria-label="Extra price" className="w-28" prefix="₹" type="number" min={0} step="any" value={c.price} onChange={(e) => update(i, { price: Number(e.target.value || 0) })} />
                  </label>
                )}
              </div>
              {c.type === "select" && (
                <div className="mt-3 space-y-2">
                  {c.values.map((v, k) => (
                    <div key={k} className="flex items-center gap-2 text-sm">
                      <Input aria-label="Choice" className="w-60" value={v.label} placeholder="Choice" onChange={(e) => update(i, { values: c.values.map((x, n) => (n === k ? { ...x, label: e.target.value } : x)) })} />
                      <AffixInput aria-label="Choice extra price" className="w-28" prefix="+₹" type="number" min={0} step="any" value={v.price} onChange={(e) => update(i, { values: c.values.map((x, n) => (n === k ? { ...x, price: Number(e.target.value || 0) } : x)) })} />
                      <button type="button" className="grid size-9 place-items-center rounded-lg text-gray-400 hover:bg-gray-100" aria-label="Remove choice" onClick={() => update(i, { values: c.values.filter((_, n) => n !== k) })}>
                        <TrashIcon className="size-4" />
                      </button>
                    </div>
                  ))}
                  <Button type="button" variant="secondary" onClick={() => update(i, { values: [...c.values, { label: "", price: 0 }] })}>Add choice</Button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-200 px-6 py-4">
        <Button
          type="button"
          variant="solid"
          icon={PlusIcon}
          onClick={() => onChange([...value, { source: "custom", attributeId: null, label: "", type: "text", required: false, multiple: false, price: 0, values: [] }])}
        >
          New custom option
        </Button>
        {attributes.length > 0 && <span className="text-xs text-gray-400">or reuse</span>}
        {attributes.map((a) => (
          <button
            key={a.id}
            type="button"
            disabled={used.has(a.id)}
            onClick={() => addFromAttribute(a.id)}
            className="rounded-full bg-white px-3 py-1 text-sm text-gray-700 ring-1 ring-gray-950/10 transition hover:bg-gray-50 disabled:opacity-40"
          >
            + {a.name}
          </button>
        ))}
        <Link href="/admin/catalog/attributes" className="ms-auto text-xs font-medium text-gray-500 hover:text-gray-700">Manage attributes</Link>
      </div>
    </Card>
  );
}
