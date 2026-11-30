/**
 * Dummy catalogue for a general online store. Not tied to any real business.
 * Prices are in ₹. `add` gives the extra price for an option value.
 *
 * Photos: `photo` names a product on dummyjson.com (free demo product images).
 * `npm run demo:images` downloads them into public/demo/; the seed uses those
 * local copies, or the dummyjson CDN when they have not been downloaded.
 */

export type DemoOption = { name: string; values: string[]; add?: Record<string, number> };

export type DemoCustomOption =
  | { attribute: string; required?: boolean; price?: number }
  | { label: string; type: "text" | "textarea" | "date" | "file"; required?: boolean; multiple?: boolean };

export type DemoProduct = {
  name: string;
  price: number;
  /** MRP as a multiple of price (shows a strike-through) */
  mrp?: number;
  description: string;
  /** dummyjson image folder, "category/product-slug" */
  photo: string;
  /** how many of that product's photos to use (1–3) */
  photos?: number;
  options?: DemoOption[];
  custom?: DemoCustomOption[];
  discounts?: { minQty: number; percent: number }[];
  stock?: number | null;
  weight?: number;
  featured?: boolean;
  quote?: boolean;
  design?: boolean;
  shipping?: boolean;
  gst?: number;
  hsn?: string;
};

export type DemoCategory = { name: string; blurb: string; products: DemoProduct[] };

export const DEMO_IMAGE_CDN = "https://cdn.dummyjson.com/product-images";

export const DEMO_ATTRIBUTES = [
  { name: "Gift wrap", type: "select" as const, values: ["No gift wrap", "Gift wrap"] },
  { name: "Gift message", type: "textarea" as const },
  { name: "Engraving text", type: "text" as const },
  { name: "Delivery date", type: "date" as const },
];

const bulk = [
  { minQty: 5, percent: 5 },
  { minQty: 10, percent: 10 },
];

export const DEMO_CATALOG: DemoCategory[] = [
  {
    name: "Electronics",
    blurb: "Phones, laptops, audio and smart gadgets.",
    products: [
      {
        name: "Wireless Earphones",
        price: 1499, mrp: 2.0, featured: true, weight: 120, gst: 18, hsn: "8518",
        photo: "mobile-accessories/beats-flex-wireless-earphones",
        description: "Neckband earphones with magnetic earbuds, 12-hour battery, quick charge and a built-in mic for calls.",
        options: [{ name: "Colour", values: ["Black", "Blue", "Grey"] }],
        stock: 40,
      },
      {
        name: "Smartphone 6.6\" 128 GB",
        price: 11999, mrp: 1.25, featured: true, weight: 300, gst: 18, hsn: "8517",
        photo: "smartphones/realme-c35", photos: 2,
        description: "6.6-inch FHD+ display, 50 MP triple camera, 5000 mAh battery with 18 W fast charging. Dual SIM.",
        options: [
          { name: "Storage", values: ["4 GB + 64 GB", "4 GB + 128 GB"], add: { "4 GB + 128 GB": 1500 } },
          { name: "Colour", values: ["Glowing Green", "Glowing Black"] },
        ],
        stock: 20,
      },
      {
        name: "Ultrabook Laptop 14\"",
        price: 64990, mrp: 1.2, weight: 1600, gst: 18, hsn: "8471",
        photo: "laptops/asus-zenbook-pro-dual-screen-laptop", photos: 2,
        description: "Thin and light 14-inch laptop with 16 GB RAM, 512 GB SSD, backlit keyboard and all-day battery.",
        options: [{ name: "Memory", values: ["16 GB / 512 GB", "16 GB / 1 TB"], add: { "16 GB / 1 TB": 8000 } }],
        stock: 8,
      },
      {
        name: "Android Tablet 10\"",
        price: 18999, mrp: 1.3, weight: 550, gst: 18, hsn: "8471",
        photo: "tablets/samsung-galaxy-tab-white", photos: 2,
        description: "10.5-inch display, quad speakers and a long-lasting battery. Great for movies, classes and reading.",
        options: [{ name: "Connectivity", values: ["Wi-Fi", "Wi-Fi + 4G"], add: { "Wi-Fi + 4G": 3000 } }],
        stock: 12,
      },
      {
        name: "Smart Speaker",
        price: 4499, mrp: 1.5, weight: 800, gst: 18, hsn: "8518",
        photo: "mobile-accessories/amazon-echo-plus",
        description: "Voice-controlled speaker with rich 360° sound. Play music, set alarms and control smart lights.",
        stock: 15,
      },
      {
        name: "Wireless Charging Pad",
        price: 1299, mrp: 1.6, weight: 200, gst: 18, hsn: "8504",
        photo: "mobile-accessories/apple-airpower-wireless-charger",
        description: "15 W fast wireless charger for Qi phones and earbuds, with a non-slip surface and LED indicator.",
        stock: 50,
      },
    ],
  },
  {
    name: "Men's Fashion",
    blurb: "Shirts, sneakers and everyday essentials.",
    products: [
      {
        name: "Men's Check Shirt",
        price: 899, mrp: 1.8, featured: true, weight: 250, gst: 5, hsn: "6205",
        photo: "mens-shirts/men-check-shirt", photos: 2,
        description: "Soft cotton shirt in a classic check, regular fit with a button-down collar.",
        options: [
          { name: "Size", values: ["S", "M", "L", "XL", "XXL"], add: { XXL: 100 } },
          { name: "Colour", values: ["Blue", "Red"] },
        ],
        discounts: bulk,
      },
      {
        name: "Flannel Plaid Shirt",
        price: 1199, mrp: 1.6, weight: 300, gst: 5, hsn: "6205",
        photo: "mens-shirts/man-plaid-shirt", photos: 2,
        description: "Brushed flannel for cooler days. Wear it buttoned up or open over a tee.",
        options: [{ name: "Size", values: ["S", "M", "L", "XL"] }],
      },
      {
        name: "Short Sleeve Casual Shirt",
        price: 749, mrp: 1.7, weight: 200, gst: 5, hsn: "6205",
        photo: "mens-shirts/man-short-sleeve-shirt", photos: 2,
        description: "Breathable short-sleeve shirt with a relaxed fit, made for warm weather.",
        options: [{ name: "Size", values: ["S", "M", "L", "XL"] }],
      },
      {
        name: "Sports Sneakers",
        price: 2499, mrp: 1.6, featured: true, weight: 800, gst: 12, hsn: "6404",
        photo: "mens-shoes/sports-sneakers-off-white-&-red", photos: 2,
        description: "Lightweight sneakers with a cushioned sole and breathable mesh upper for all-day comfort.",
        options: [{ name: "UK size", values: ["6", "7", "8", "9", "10", "11"] }],
        stock: 30,
      },
      {
        name: "Running Trainers",
        price: 3299, mrp: 1.5, weight: 750, gst: 12, hsn: "6404",
        photo: "mens-shoes/puma-future-rider-trainers", photos: 2,
        description: "Retro-style trainers with a grippy rubber outsole and padded collar.",
        options: [{ name: "UK size", values: ["6", "7", "8", "9", "10"] }],
        stock: 25,
      },
      {
        name: "Leather Strap Watch",
        price: 1999, mrp: 1.8, weight: 150, gst: 18, hsn: "9102",
        photo: "mens-watches/brown-leather-belt-watch", photos: 2,
        description: "Analog watch with a genuine leather strap, date window and 30 m water resistance.",
        custom: [{ attribute: "Engraving text", price: 199 }, { attribute: "Gift wrap", price: 49 }],
        stock: 18,
      },
    ],
  },
  {
    name: "Women's Fashion",
    blurb: "Dresses, bags, footwear and jewellery.",
    products: [
      {
        name: "Floral Summer Dress",
        price: 1299, mrp: 1.8, featured: true, weight: 250, gst: 5, hsn: "6204",
        photo: "tops/girl-summer-dress", photos: 2,
        description: "Light, flowy dress with a flattering waist and a soft lining. Perfect for brunch or holidays.",
        options: [{ name: "Size", values: ["XS", "S", "M", "L", "XL"] }],
      },
      {
        name: "Grey Midi Dress",
        price: 1599, mrp: 1.6, weight: 300, gst: 5, hsn: "6204",
        photo: "tops/gray-dress", photos: 2,
        description: "Elegant midi dress in a soft knit that works from office to evening.",
        options: [{ name: "Size", values: ["S", "M", "L", "XL"] }],
      },
      {
        name: "Blue Skater Frock",
        price: 999, mrp: 1.7, weight: 220, gst: 5, hsn: "6204",
        photo: "tops/blue-frock", photos: 2,
        description: "Fit-and-flare frock with a round neck and a comfortable stretch fabric.",
        options: [{ name: "Size", values: ["S", "M", "L"] }],
      },
      {
        name: "Structured Handbag",
        price: 2199, mrp: 1.7, featured: true, weight: 600, gst: 12, hsn: "4202",
        photo: "womens-bags/blue-women's-handbag", photos: 2,
        description: "Roomy handbag with a zip pocket, phone sleeve and a detachable shoulder strap.",
        custom: [{ attribute: "Gift wrap", price: 49 }],
        stock: 22,
      },
      {
        name: "Block Heel Shoes",
        price: 1799, mrp: 1.6, weight: 700, gst: 12, hsn: "6403",
        photo: "womens-shoes/red-shoes", photos: 2,
        description: "Comfortable block heels with a cushioned footbed and an ankle strap.",
        options: [{ name: "UK size", values: ["3", "4", "5", "6", "7"] }],
        stock: 20,
      },
      {
        name: "Green Drop Earrings",
        price: 599, mrp: 2.0, weight: 30, gst: 3, hsn: "7117",
        photo: "womens-jewellery/green-oval-earring", photos: 2,
        description: "Gold-tone drop earrings with green stones. Hypoallergenic and lightweight.",
        custom: [{ attribute: "Gift wrap", price: 49 }, { attribute: "Gift message" }],
        stock: 35,
      },
    ],
  },
  {
    name: "Home & Kitchen",
    blurb: "Cookware, appliances and décor.",
    products: [
      {
        name: "Personal Blender",
        price: 2499, mrp: 1.6, featured: true, weight: 1800, gst: 18, hsn: "8509",
        photo: "kitchen-accessories/boxed-blender", photos: 2,
        description: "500 W blender with two travel jars. Smoothies, shakes and chutneys in seconds.",
        stock: 14,
      },
      {
        name: "Carbon Steel Wok",
        price: 1199, mrp: 1.4, weight: 1500, gst: 12, hsn: "7323",
        photo: "kitchen-accessories/carbon-steel-wok",
        description: "Pre-seasoned 30 cm wok that heats fast and evenly. Works on gas and induction.",
        stock: 20,
      },
      {
        name: "Insulated Lunch Box",
        price: 649, mrp: 1.5, weight: 600, gst: 12, hsn: "3924",
        photo: "kitchen-accessories/lunch-box",
        description: "Leak-proof lunch box with three containers and an insulated carry bag.",
        options: [{ name: "Colour", values: ["Blue", "Green", "Pink"] }],
        discounts: bulk,
      },
      {
        name: "Spice Rack Organiser",
        price: 899, mrp: 1.4, weight: 1200, gst: 18, hsn: "7323",
        photo: "kitchen-accessories/spice-rack",
        description: "Two-tier rack with 12 glass jars and labels. Keeps your counter neat.",
      },
      {
        name: "Bedside Table Lamp",
        price: 1499, mrp: 1.5, weight: 1100, gst: 18, hsn: "9405",
        photo: "home-decoration/table-lamp",
        description: "Warm-light lamp with a fabric shade. LED bulb included.",
        stock: 16,
      },
      {
        name: "Ceramic Plant Pot",
        price: 449, mrp: 1.4, weight: 900, gst: 12, hsn: "6913",
        photo: "home-decoration/plant-pot", photos: 2,
        description: "Matte ceramic pot with a drainage hole and saucer. Plant not included.",
        options: [{ name: "Size", values: ["Small", "Medium", "Large"], add: { Medium: 150, Large: 350 } }],
      },
    ],
  },
  {
    name: "Beauty & Personal Care",
    blurb: "Makeup, skincare and bath essentials.",
    products: [
      {
        name: "Eyeshadow Palette",
        price: 799, mrp: 1.6, featured: true, weight: 150, gst: 18, hsn: "3304",
        photo: "beauty/eyeshadow-palette-with-mirror",
        description: "12 blendable matte and shimmer shades with a built-in mirror.",
        stock: 40,
      },
      {
        name: "Matte Lipstick",
        price: 399, mrp: 1.5, weight: 30, gst: 18, hsn: "3304",
        photo: "beauty/red-lipstick",
        description: "Long-wear matte lipstick that stays put for up to 12 hours.",
        options: [{ name: "Shade", values: ["Ruby Red", "Nude Pink", "Coral", "Berry"] }],
        stock: 60,
      },
      {
        name: "Gel Nail Polish",
        price: 249, mrp: 1.4, weight: 40, gst: 18, hsn: "3304",
        photo: "beauty/red-nail-polish",
        description: "Glossy, chip-resistant polish with a gel finish. No lamp needed.",
        options: [{ name: "Shade", values: ["Cherry Red", "Blush", "Plum"] }],
        discounts: bulk,
      },
      {
        name: "Volumising Mascara",
        price: 349, mrp: 1.5, weight: 30, gst: 18, hsn: "3304",
        photo: "beauty/essence-mascara-lash-princess",
        description: "Lifts and volumises lashes without clumping. Smudge-proof formula.",
      },
      {
        name: "Natural Hand Wash",
        price: 299, mrp: 1.3, weight: 500, gst: 18, hsn: "3401",
        photo: "skin-care/attitude-super-leaves-hand-soap", photos: 2,
        description: "Plant-based hand wash, gentle on skin with a fresh leafy scent.",
        discounts: bulk,
      },
      {
        name: "Body & Face Lotion",
        price: 349, mrp: 1.3, weight: 400, gst: 18, hsn: "3304",
        photo: "skin-care/vaseline-men-body-and-face-lotion", photos: 2,
        description: "Light, non-greasy lotion that hydrates for 24 hours.",
      },
    ],
  },
  {
    name: "Grocery",
    blurb: "Pantry staples, fresh picks and drinks.",
    products: [
      {
        name: "Pure Honey",
        price: 349, mrp: 1.3, featured: true, weight: 550, gst: 0, hsn: "0409",
        photo: "groceries/honey-jar",
        description: "Raw, unprocessed honey in a glass jar. No added sugar.",
        options: [{ name: "Pack", values: ["500 g", "1 kg"], add: { "1 kg": 300 } }],
      },
      {
        name: "Premium Basmati Rice",
        price: 199, mrp: 1.2, weight: 1000, gst: 5, hsn: "1006",
        photo: "groceries/rice",
        description: "Aged long-grain basmati that cooks up fluffy and fragrant.",
        options: [{ name: "Pack", values: ["1 kg", "5 kg"], add: { "5 kg": 750 } }],
        discounts: bulk,
      },
      {
        name: "Sunflower Cooking Oil",
        price: 179, mrp: 1.15, weight: 1000, gst: 5, hsn: "1512",
        photo: "groceries/cooking-oil",
        description: "Light, refined sunflower oil for everyday cooking and frying.",
        options: [{ name: "Pack", values: ["1 litre", "5 litre"], add: { "5 litre": 650 } }],
      },
      {
        name: "Farm Fresh Eggs",
        price: 89, weight: 700, gst: 0, hsn: "0407", shipping: true,
        photo: "groceries/eggs",
        description: "A dozen fresh eggs from free-range farms, delivered within the city.",
        options: [{ name: "Pack", values: ["6 eggs", "12 eggs"], add: { "12 eggs": 80 } }],
      },
      {
        name: "Fresh Apples",
        price: 229, weight: 1000, gst: 0, hsn: "0808",
        photo: "groceries/apple",
        description: "Crisp, sweet apples, hand-picked and packed fresh.",
        options: [{ name: "Pack", values: ["1 kg", "2 kg"], add: { "2 kg": 210 } }],
      },
      {
        name: "Mixed Fruit Juice",
        price: 120, mrp: 1.2, weight: 1100, gst: 12, hsn: "2009",
        photo: "groceries/juice",
        description: "No added preservatives. One-litre pack, best served chilled.",
        discounts: bulk,
      },
    ],
  },
  {
    name: "Sports & Fitness",
    blurb: "Gear for the game, the gym and the outdoors.",
    products: [
      {
        name: "English Willow Cricket Bat",
        price: 3499, mrp: 1.4, featured: true, weight: 1200, gst: 12, hsn: "9506",
        photo: "sports-accessories/cricket-bat",
        description: "Grade 2 English willow with a thick edge, cane handle and anti-scuff sheet.",
        options: [{ name: "Size", values: ["5", "6", "Short Handle"], add: { "Short Handle": 500 } }],
        stock: 10,
      },
      {
        name: "Training Football",
        price: 699, mrp: 1.5, weight: 450, gst: 12, hsn: "9506",
        photo: "sports-accessories/football",
        description: "Machine-stitched size 5 ball for grass and turf.",
      },
      {
        name: "Graphite Tennis Racket",
        price: 2799, mrp: 1.4, weight: 300, gst: 12, hsn: "9506",
        photo: "sports-accessories/tennis-racket",
        description: "Lightweight racket with a large sweet spot. Strung and ready to play, cover included.",
        stock: 12,
      },
      {
        name: "Outdoor Basketball",
        price: 899, mrp: 1.5, weight: 600, gst: 12, hsn: "9506",
        photo: "sports-accessories/basketball",
        description: "Size 7 rubber basketball with deep channels for a sure grip.",
      },
      {
        name: "Feather Shuttlecocks (Pack of 10)",
        price: 549, mrp: 1.3, weight: 100, gst: 12, hsn: "9506",
        photo: "sports-accessories/feather-shuttlecock",
        description: "Tournament-grade goose feather shuttles with a natural cork base.",
        discounts: bulk,
      },
      {
        name: "Whey Protein Powder",
        price: 2199, mrp: 1.4, weight: 1100, gst: 18, hsn: "2106",
        photo: "groceries/protein-powder",
        description: "24 g protein per scoop with added BCAAs. Mixes easily with water or milk.",
        options: [{ name: "Flavour", values: ["Chocolate", "Vanilla"] }],
        stock: 30,
      },
    ],
  },
  {
    name: "Accessories",
    blurb: "Watches, sunglasses, bags and travel gear.",
    products: [
      {
        name: "Classic Sunglasses",
        price: 999, mrp: 1.8, featured: true, weight: 80, gst: 12, hsn: "9004",
        photo: "sunglasses/classic-sun-glasses", photos: 2,
        description: "UV400 polarised lenses in a timeless frame. Case and cloth included.",
        stock: 40,
      },
      {
        name: "Aviator Sunglasses",
        price: 1199, mrp: 1.7, weight: 80, gst: 12, hsn: "9004",
        photo: "sunglasses/black-sun-glasses", photos: 2,
        description: "Lightweight metal aviators with scratch-resistant lenses.",
        stock: 30,
      },
      {
        name: "Women's Wrist Watch",
        price: 2499, mrp: 1.6, weight: 120, gst: 18, hsn: "9102",
        photo: "womens-watches/women's-wrist-watch", photos: 2,
        description: "Minimal dial with a stainless steel bracelet and quartz movement.",
        custom: [{ attribute: "Engraving text", price: 199 }, { attribute: "Gift wrap", price: 49 }, { attribute: "Gift message" }],
        stock: 15,
      },
      {
        name: "Faux Leather Backpack",
        price: 1899, mrp: 1.6, weight: 700, gst: 12, hsn: "4202",
        photo: "womens-bags/white-faux-leather-backpack", photos: 2,
        description: "Water-resistant backpack with a padded laptop sleeve and anti-theft back pocket.",
        stock: 20,
      },
      {
        name: "Leather Tote Bag",
        price: 2999, mrp: 1.5, weight: 800, gst: 12, hsn: "4202",
        photo: "womens-bags/heshe-women's-leather-bag", photos: 2,
        description: "Genuine leather tote with a magnetic closure and inner zip pocket.",
        stock: 10,
      },
      {
        name: "Selfie Stick Tripod",
        price: 799, mrp: 1.7, weight: 250, gst: 18, hsn: "9620",
        photo: "mobile-accessories/selfie-stick-monopod",
        description: "Extendable selfie stick that doubles as a tripod, with a Bluetooth remote.",
        stock: 45,
      },
    ],
  },
];

/** "Frequently bought together": [main product, suggested product, ₹ off the suggested one] */
export const DEMO_COMBOS: [string, string, number][] = [
  ["Smartphone 6.6\" 128 GB", "Wireless Earphones", 200],
  ["Men's Check Shirt", "Sports Sneakers", 150],
  ["Structured Handbag", "Green Drop Earrings", 100],
  ["English Willow Cricket Bat", "Training Football", 100],
  ["Premium Basmati Rice", "Sunflower Cooking Oil", 30],
  ["Ultrabook Laptop 14\"", "Wireless Charging Pad", 200],
];

export const DEMO_COUPONS = [
  { code: "WELCOME10", description: "10% off your first order (up to ₹200)", type: "percent" as const, value: 10, maxDiscount: 200, firstOrderOnly: true },
  { code: "FLAT100", description: "₹100 off on orders above ₹999", type: "fixed" as const, value: 100, minOrder: 999 },
  { code: "FREESHIP", description: "Free delivery on orders above ₹499", type: "free_delivery" as const, value: 0, minOrder: 499 },
  { code: "STYLE15", description: "15% off women's fashion (up to ₹500)", type: "percent" as const, value: 15, maxDiscount: 500, category: "Women's Fashion" },
  { code: "VIP20", description: "Private 20% code for loyal customers", type: "percent" as const, value: 20, maxDiscount: 1000, isPublic: false, perCustomer: 1 },
];

export const DEMO_TESTIMONIALS = [
  { name: "Priya S.", location: "Chennai", rating: 5, message: "The summer dress fits perfectly and arrived in two days. Easy returns too, so ordering was stress-free." },
  { name: "Rahul K.", location: "Bengaluru", rating: 5, message: "Got the earphones and a phone at a better price than anywhere else. Smooth checkout and quick delivery." },
  { name: "Anitha R.", location: "Hyderabad", rating: 4, message: "My monthly groceries now come from here. Fresh stock, honest prices and the delivery is always on time." },
  { name: "Mohammed F.", location: "Mumbai", rating: 5, message: "Paid cash on delivery, tracked the order the whole way, and the sneakers are great quality." },
];

export type DemoNewsletterSubscriber = {
  email: string;
  status: "SUBSCRIBED" | "UNSUBSCRIBED";
  consentDaysAgo: number;
  unsubscribeDaysAgo?: number;
};

export const DEMO_NEWSLETTER_SUBSCRIBERS: DemoNewsletterSubscriber[] = [
  { email: "asha.newsletter@example.com", status: "SUBSCRIBED" as const, consentDaysAgo: 3 },
  { email: "kiran.newsletter@example.com", status: "SUBSCRIBED" as const, consentDaysAgo: 12 },
  { email: "meera.newsletter@example.com", status: "SUBSCRIBED" as const, consentDaysAgo: 26 },
  { email: "arjun.newsletter@example.com", status: "UNSUBSCRIBED" as const, consentDaysAgo: 40, unsubscribeDaysAgo: 21 },
];

export const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Where a demo photo is saved locally, relative to public/. */
export const demoPhotoFile = (p: DemoProduct, n: number) => `demo/products/${slugify(p.name)}-${n}.webp`;

/** Local photo URLs for a demo product. Run `npm run demo:images` if any file is missing. */
export function demoPhotos(p: DemoProduct): string[] {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("node:fs") as typeof import("node:fs");
  return Array.from({ length: p.photos ?? 1 }, (_, i) => {
    const file = demoPhotoFile(p, i + 1);
    if (!fs.existsSync(`public/${file}`)) {
      throw new Error(`Missing demo photo for "${p.name}": public/${file}. Run npm run demo:images.`);
    }
    return `/${file}`;
  });
}
