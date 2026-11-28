/** Demo products are real sample label photos; picking one runs the full OCR pipeline on it. */
export interface DemoProduct {
  id: string;
  brand: string;
  name: string;
  kind: string;
  src: string;
}

export const DEMO_PRODUCTS: DemoProduct[] = [
  { id: "01-cloud-milk-cleanser", brand: "Oat & Ivy", name: "Cloud Milk Cleanser", kind: "Cleanser" },
  { id: "02-clarifying-gel-wash", brand: "Lumen Lab", name: "Clarifying Gel Wash", kind: "BHA cleanser" },
  { id: "06-glow-tonic", brand: "Halo Botanics", name: "Glow Tonic", kind: "Glycolic toner" },
  { id: "10-vitamin-c-serum", brand: "Dewline", name: "Radiance C15 Serum", kind: "Vitamin C" },
  { id: "11-niacinamide-zinc", brand: "Northfold", name: "Niacinamide 10% + Zinc", kind: "Niacinamide" },
  { id: "15-retinoid-emulsion", brand: "Lumen Lab", name: "Gentle Retinoid Emulsion", kind: "Retinoid" },
  { id: "16-aha-resurfacing-serum", brand: "Dewline", name: "Overnight AHA 10% Serum", kind: "AHA serum" },
  { id: "19-bpo-spot-gel", brand: "Northfold", name: "Blemish Spot Gel", kind: "Benzoyl peroxide" },
  { id: "22-ceramide-barrier-cream", brand: "Northfold", name: "Ceramide Barrier Cream", kind: "Moisturizer" },
  { id: "26-rosehip-face-oil", brand: "Fernhaus", name: "Rosehip Face Oil", kind: "Face oil" },
  { id: "28-invisible-fluid-spf50", brand: "Lumen Lab", name: "Invisible Fluid SPF 50", kind: "Sunscreen" },
  { id: "25-retinal-night-cream", brand: "Halo Botanics", name: "Retinal Night Cream", kind: "Retinal cream" },
].map((p) => ({ ...p, src: `/samples/${p.id}.jpg` }));

/** A ready-made shelf that shows off ordering, alternate nights and an SPF step. */
export const DEMO_SHELF = [
  "01-cloud-milk-cleanser",
  "10-vitamin-c-serum",
  "16-aha-resurfacing-serum",
  "15-retinoid-emulsion",
  "22-ceramide-barrier-cream",
  "28-invisible-fluid-spf50",
];
