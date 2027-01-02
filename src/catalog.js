import { evaluate } from "./calculate.js";
import { BATCH1_TOOLS } from "./batch1-catalog.js";
import { defaultFrames } from "./batch1.js";

export const DISCLAIMER = "This is a material estimate. Check product labels and local requirements before you buy or build.";
export const EMAIL = "alan.chang198807@gmail.com";
export const SAVE_NOTE = "Settings are saved on this device, so you don't have to re-enter them next time.";
export const STAY_NOTE = "Your numbers stay in this browser. Nothing you type is uploaded.";
export const SITE_NAME = "Home DIY Material Calculators";
export const SUPPLIER = "Check the product or supplier. Their number can differ.";

export const HOW = [
  "Type the measurements. An example is already filled in, so a result shows right away.",
  "Press Clear to empty the fields, or Reset to defaults to bring the example back.",
  "Press Copy result or Print to take the numbers with you.",
];

export const GROUPS = [
  { id: "hardscape", name: "Hardscape & Gravel" },
  { id: "garden", name: "Garden & Lawn" },
  { id: "volume", name: "Volume" },
  { id: "outdoor", name: "Outdoor & Lumber" },
  { id: "interior", name: "Interior" },
];

export const FEATURED = ["mulch", "gravel", "paint", "cubic-yard", "board-foot", "soil"];

const BAGS = [0.5, 0.75, 1, 1.5, 2, 3].map((value) => ({ value, label: `${value} cu ft` }));

const money = (id, key, label) => ({
  id, key, label, kind: "money", value: "", optional: true,
  hint: "Optional. Type your own price in US dollars. Nothing here is a store price.",
});

const waste = (value, hint = "From 0 to 50%. Use 0 if you do not want extra material.") => ({
  id: "waste", key: "wastePct", label: "Extra (%)", kind: "percent", value, suffix: "%", allowZero: true, hint,
});

const depth = (value, label = "Depth", hint = "", hintMetric = "") => ({
  id: "thickness", key: "thicknessIn", label, kind: "in", value, ...(hint ? { hint } : {}), ...(hintMetric ? { hintMetric } : {}),
});

const density = (value, hint = `Starting value ${value} tons per cubic yard. ${SUPPLIER}`) => ({
  id: "density", key: "density", label: "Density", kind: "density", value, hint,
});

const bag = (value) => ({
  id: "bag", key: "bagFt3", label: "Bag size", kind: "select", value,
  options: BAGS, hint: "Match the size printed on the bag.",
});

function volumeTool(partial) {
  return {
    areas: {
      shapes: ["rect", "circle", "triangle"],
      initial: [{ shape: "rect", lengthFt: partial.length, widthFt: partial.width }],
    },
    fields: [
      depth(partial.depth, partial.depthLabel || "Depth", partial.depthHint || "", partial.depthHintMetric || ""),
      ...(partial.tons ? [density(partial.density)] : []),
      ...(partial.bags ? [bag(partial.bag)] : []),
      waste(partial.waste ?? 0),
      money("priceBag", "priceBag", "Price per bag"),
      money("priceYard", "priceYard", "Price per cubic yard"),
    ],
    ...partial,
  };
}

export const TOOLS = [
  {
    id: "paver",
    name: "Paver Calculator",
    title: "Paver Calculator – Pavers, Base Gravel & Sand",
    path: "/",
    group: "hardscape",
    purpose: "Count pavers, base gravel, and bedding sand for a patio or walkway.",
    description: "Estimate paver count, base gravel, and bedding sand in cubic yards, tons, and bags for a patio or walkway.",
    blurb: "Pavers, base gravel, and bedding sand in yards, tons, and bags.",
    keywords: "paver patio walkway base sand",
    before: "12 ft by 16 ft, pavers 4 in by 8 in, 10% extra, 4 in of base, 1 in of sand, 0.5 cu ft bags.",
    after: "951 pavers. Base: 64 cu ft, 2.370 cu yd, 128 bags, 3.32 tons. Sand: 16 cu ft, 0.593 cu yd, 32 bags, 0.80 tons.",
    areas: { shapes: ["rect", "circle", "triangle"], initial: [{ shape: "rect", lengthFt: 12, widthFt: 16 }] },
    fields: [
      { id: "paverL", key: "paverLIn", label: "Paver length", kind: "in", value: 4 },
      { id: "paverW", key: "paverWIn", label: "Paver width", kind: "in", value: 8 },
      waste(10, "From 0 to 50%. A straight layout is often counted with 5% extra. A herringbone or curved layout is often counted with 15% extra."),
      { id: "baseIn", key: "baseIn", label: "Base depth", kind: "in", value: 4, hint: "The example uses 4 in. Change it to the depth you plan to lay." },
      { id: "sandIn", key: "sandIn", label: "Sand depth", kind: "in", value: 1 },
      bag(0.5),
      { id: "baseDensity", key: "baseDensity", label: "Base density", kind: "density", value: 1.4, hint: `Base gravel starts at 1.4 tons per cubic yard (about 1,661 kg/m³). ${SUPPLIER}` },
      { id: "sandDensity", key: "sandDensity", label: "Sand density", kind: "density", value: 1.35, hint: `Sand starts at 1.35 tons per cubic yard. ${SUPPLIER}` },
      money("priceBag", "priceBag", "Price per bag"),
      money("priceYard", "priceYard", "Price per cubic yard"),
    ],
    related: ["paver-base", "paver-sand", "gravel", "pea-gravel"],
    faqs: [
      { q: "What does the 12 by 16 ft example buy?", a: "951 pavers, 2.370 cubic yards of base (128 bags, 3.32 tons), and 0.593 cubic yards of sand (32 bags, 0.80 tons)." },
      { q: "Why is 12 ft 6 in still 990 pavers, not 991?", a: "900 × 1.10 = 990 pavers." },
      { q: "Where do the starting densities come from?", a: "Base gravel starts at 1.4 tons per cubic yard and bedding sand at 1.35. These are typical values, not a named lab test. Check the product or supplier." },
      { q: "Can I add a round area or more than one area?", a: "Yes. Choose a rectangle, circle, or triangle, then press Add area. You can keep up to 20 areas. Remove one and the total updates." },
    ],
  },
  volumeTool({
    id: "mulch",
    name: "Mulch Calculator",
    title: "Mulch Calculator – Cubic Yards & Bags",
    path: "/mulch-calculator/",
    group: "garden",
    purpose: "Turn a bed or tree ring into cubic yards and bags of mulch.",
    description: "Calculate mulch in cubic feet, cubic yards, and bags for beds and round tree rings.",
    blurb: "Cubic yards and bags of mulch for beds and tree rings.",
    keywords: "how much mulch do i need yards of mulch mulch bag",
    before: "A 20 ft by 4 ft bed, 3 in deep, in 2 cu ft bags.",
    after: "20 cu ft, 0.741 cu yd, 10 bags at 2 cu ft, or 7 bags at 3 cu ft.",
    length: 20, width: 4, depth: 3, depthLabel: "Depth", depthHint: "2–4 in is common.", depthHintMetric: "5–10 cm is common.", bags: true, bag: 2, tons: false,
    related: ["soil", "compost", "sand", "sod"],
    faqs: [
      { q: "How much mulch do I need?", a: "For the 20 ft by 4 ft bed at 3 in, you need 20 cubic feet, which is 0.741 cubic yards." },
      { q: "Is this a yards of mulch calculator and a mulch bag calculator?", a: "Yes. The yards line is the bulk order. The bag lines use the same volume: 10 bags at 2 cu ft, or 7 bags at 3 cu ft." },
      { q: "How do I add a tree ring?", a: "Set the shape to Circle and enter the diameter. A 6 ft ring at 3 in is 7.069 cubic feet, 0.262 cubic yards, and 4 bags of 2 cu ft." },
    ],
  }),
  volumeTool({
    id: "gravel",
    name: "Gravel Calculator",
    title: "Gravel Calculator – Cubic Yards, Tons & Bags",
    path: "/gravel-calculator/",
    group: "hardscape",
    purpose: "See a gravel order in cubic yards, tons, and bags from the length, width, and depth.",
    description: "Calculate gravel in cubic yards, tons, and bags, with a density you can change.",
    blurb: "Cubic yards, tons, and bags of gravel.",
    keywords: "how much gravel do i need tons of gravel crushed stone",
    before: "10 ft by 20 ft, 3 in deep, density 1.4 tons per cubic yard, 0.5 cu ft bags.",
    after: "50 cu ft, 1.852 cu yd, 2.59 tons, 100 bags.",
    length: 10, width: 20, depth: 3, tons: true, density: 1.4, bags: true, bag: 0.5,
    related: ["driveway", "rock", "pea-gravel", "tons"],
    faqs: [
      { q: "How much gravel do I need?", a: "A 10 ft by 20 ft area at 3 in is 50 cubic feet, 1.852 cubic yards, 2.59 tons, and 100 bags of 0.5 cu ft." },
      { q: "Can I use this as a tons of gravel calculator?", a: "Yes. The weight line is the ton figure. Change the density if your supplier quotes a different number than 1.4 tons per cubic yard." },
      { q: "Does crushed stone use the same steps?", a: "Yes. Crushed stone uses this same volume math. Set the density to the figure your supplier gives you." },
    ],
  }),
  volumeTool({
    id: "paver-base",
    name: "Paver Base Calculator",
    title: "Paver Base Calculator – Gravel Base in Yards, Tons & Bags",
    path: "/paver-base-calculator/",
    group: "hardscape",
    purpose: "Estimate only the gravel under a paver project, in yards, tons, and bags.",
    description: "Calculate paver base gravel in cubic yards, tons, and bags from the patio size and depth.",
    blurb: "Base gravel in yards, tons, and bags.",
    keywords: "paver base gravel",
    before: "12 ft by 16 ft, 4 in deep, density 1.4, 0.5 cu ft bags.",
    after: "64 cu ft, 2.370 cu yd, 128 bags, 3.32 tons.",
    length: 12, width: 16, depth: 4, tons: true, density: 1.4, bags: true, bag: 0.5,
    related: ["paver", "paver-sand", "gravel", "tons"],
    faqs: [
      { q: "What is in the example?", a: "12 ft by 16 ft at 4 in is 64 cubic feet, 2.370 cubic yards, 128 bags, and 3.32 tons." },
      { q: "Where do I change the depth?", a: "Edit Depth. The example uses 4 in. The page does not tell you how thick a base must be." },
      { q: "What if my supplier uses a different density?", a: `Change Density. It starts at 1.4 tons per cubic yard. ${SUPPLIER}` },
    ],
  }),
  volumeTool({
    id: "paver-sand",
    name: "Paver Sand Calculator",
    title: "Paver Sand Calculator – Bedding Sand in Bags & Tons",
    path: "/paver-sand-calculator/",
    group: "hardscape",
    purpose: "Estimate bedding sand for pavers in bags, cubic yards, and tons.",
    description: "Calculate bedding sand for a paver project in bags, cubic yards, and tons.",
    blurb: "Bedding sand in bags, yards, and tons.",
    keywords: "paver bedding sand",
    before: "12 ft by 16 ft, 1 in of sand, density 1.35, 0.5 cu ft bags.",
    after: "16 cu ft, 0.593 cu yd, 32 bags, 0.80 tons.",
    length: 12, width: 16, depth: 1, depthLabel: "Sand depth", tons: true, density: 1.35, bags: true, bag: 0.5,
    related: ["paver", "paver-base", "sand", "gravel"],
    faqs: [
      { q: "What does the example need?", a: "12 ft by 16 ft at 1 in is 16 cubic feet, 0.593 cubic yards, 32 bags, and 0.80 tons." },
      { q: "What density does the calculator start with?", a: `1.35 tons per cubic yard. ${SUPPLIER}` },
      { q: "Can I price the sand?", a: "Type your price per bag or per cubic yard. Leave it blank if you only want the quantity." },
    ],
  }),
  volumeTool({
    id: "pea-gravel",
    name: "Pea Gravel Calculator",
    title: "Pea Gravel Calculator – Yards, Tons & Bags",
    path: "/pea-gravel-calculator/",
    group: "hardscape",
    purpose: "Estimate pea gravel for a round play area or path in yards, tons, and bags.",
    description: "Calculate pea gravel for a circle or other area in cubic yards, tons, and bags.",
    blurb: "Pea gravel in yards, tons, and bags.",
    keywords: "pea gravel play area",
    before: "A circle 10 ft across, 4 in deep, density 1.4, 0.5 cu ft bags.",
    after: "26.18 cu ft, 0.970 cu yd, 1.36 tons, 53 bags.",
    length: 10, width: 10, depth: 4, tons: true, density: 1.4, bags: true, bag: 0.5,
    areas: { shapes: ["circle", "rect", "triangle"], initial: [{ shape: "circle", diameterFt: 10 }] },
    related: ["gravel", "rock", "paver", "driveway"],
    faqs: [
      { q: "What does a 10 ft circle at 4 in need?", a: "26.18 cubic feet, 0.970 cubic yards, 1.36 tons, and 53 bags of 0.5 cu ft." },
      { q: "How is the circle measured?", a: "Enter the distance across the circle, from edge to edge. The area is π times the radius squared." },
      { q: "Can I switch to a rectangle?", a: "Yes. Change Shape to Rectangle and enter the length and width." },
    ],
  }),
  volumeTool({
    id: "driveway",
    name: "Gravel Driveway Calculator",
    title: "Gravel Driveway Calculator – How Much Gravel You Need",
    path: "/gravel-driveway-calculator/",
    group: "hardscape",
    purpose: "Estimate one layer of driveway gravel in cubic yards and tons.",
    description: "Calculate one layer of driveway gravel in cubic feet, cubic yards, and tons.",
    blurb: "One layer of driveway gravel in yards and tons.",
    keywords: "gravel driveway",
    before: "12 ft by 50 ft, one layer 4 in deep, density 1.4.",
    after: "200 cu ft, 7.407 cu yd, 10.37 tons.",
    length: 12, width: 50, depth: 4, tons: true, density: 1.4, bags: true, bag: 0.5,
    related: ["gravel", "rock", "pea-gravel", "tons"],
    backlinks: [{ href: "/asphalt-calculator/", name: "Asphalt Calculator" }],
    faqs: [
      { q: "How much gravel is in the example?", a: "12 ft by 50 ft at 4 in is 200 cubic feet, 7.407 cubic yards, and 10.37 tons." },
      { q: "Does this stack more than one layer?", a: "No. Enter the single depth you want to buy. The result is that one layer." },
      { q: "Are bags included?", a: "Yes, from the bag size you pick. The ton and yard lines are the bulk order." },
    ],
  }),
  volumeTool({
    id: "rock",
    name: "Rock Calculator",
    title: "Rock Calculator – River Rock & Landscape Rock in Yards and Tons",
    path: "/rock-calculator/",
    group: "hardscape",
    purpose: "Estimate river rock or landscape rock in cubic yards and tons.",
    description: "Calculate river rock and landscape rock in cubic yards and tons from area and depth.",
    blurb: "River rock and landscape rock in yards and tons.",
    keywords: "river rock landscape rock",
    before: "30 ft by 3 ft, 2 in deep, density 1.4.",
    after: "15 cu ft, 0.556 cu yd, 0.78 tons.",
    length: 30, width: 3, depth: 2, tons: true, density: 1.4, bags: true, bag: 0.5,
    related: ["gravel", "pea-gravel", "driveway", "paver"],
    faqs: [
      { q: "What does the example need?", a: "30 ft by 3 ft at 2 in is 15 cubic feet, 0.556 cubic yards, and 0.78 tons." },
      { q: "Is river rock different from landscape rock here?", a: "The volume steps are the same. If the weight per cubic yard differs, change Density." },
      { q: "Can I cover more than one bed?", a: "Press Add area. The yards and tons are the sum, up to 20 areas." },
    ],
  }),
  volumeTool({
    id: "sand",
    name: "Sand Calculator",
    title: "Sand Calculator – Cubic Yards, Tons & Bags",
    path: "/sand-calculator/",
    group: "garden",
    purpose: "Estimate sand for a box, a leveling layer, or a fill in yards, tons, and bags.",
    description: "Calculate sand in cubic yards, tons, and bags for a sandbox, leveling layer, or fill.",
    blurb: "Sand in cubic yards, tons, and bags.",
    keywords: "sand box leveling fill",
    before: "6 ft by 6 ft, 6 in deep, density 1.35, 0.5 cu ft bags.",
    after: "18 cu ft, 0.667 cu yd, 36 bags, 0.90 tons.",
    length: 6, width: 6, depth: 6, tons: true, density: 1.35, bags: true, bag: 0.5,
    related: ["soil", "mulch", "compost", "paver-sand"],
    faqs: [
      { q: "What does a 6 by 6 ft box at 6 in need?", a: "18 cubic feet, 0.667 cubic yards, 36 bags of 0.5 cu ft, and 0.90 tons." },
      { q: "Why is the example 6 in when a leveling layer is often thinner?", a: "The filled example is a 6 in layer so you can check the math. Change Depth to the layer you are buying." },
      { q: "What density does sand start at?", a: `1.35 tons per cubic yard. ${SUPPLIER}` },
    ],
  }),
  volumeTool({
    id: "soil",
    name: "Soil Calculator",
    title: "Soil Calculator – Topsoil, Fill Dirt & Raised Beds",
    path: "/soil-calculator/",
    group: "garden",
    purpose: "Estimate topsoil, fill dirt, or a raised bed in yards, tons, and bags.",
    description: "Calculate topsoil, fill dirt, and raised-bed soil in cubic yards, tons, and bags.",
    blurb: "Topsoil, fill dirt, and raised beds in yards, tons, and bags.",
    keywords: "topsoil fill dirt raised bed",
    before: "A raised bed 8 ft by 4 ft, 12 in high, density 1.1.",
    after: "32 cu ft, 1.185 cu yd, 1.30 tons, 22 bags at 1.5 cu ft, 32 bags at 1 cu ft, or 16 bags at 2 cu ft.",
    length: 8, width: 4, depth: 12, depthLabel: "Bed height", tons: true, density: 1.1, bags: true, bag: 1.5,
    fieldsExtra: [
      { id: "project", key: "project", label: "Project", kind: "select", value: "raised", options: [{ value: "raised", label: "Raised bed" }, { value: "spread", label: "Spread over an area" }] },
    ],
    related: ["compost", "mulch", "sand", "sod"],
    faqs: [
      { q: "How much soil does the raised bed need?", a: "8 ft by 4 ft by 12 in is 32 cubic feet, 1.185 cubic yards, and 1.30 tons. That is 22 bags at 1.5 cu ft, 32 bags at 1 cu ft, or 16 bags at 2 cu ft." },
      { q: "Does topsoil use a different formula from fill dirt?", a: "No. Both use length × width × depth. Change Density if the product is heavier or lighter than 1.1 tons per cubic yard." },
      { q: "How do I switch from a raised bed to a spread layer?", a: "Set Project to Spread over an area. The depth field is the layer you want to buy." },
    ],
  }),
  volumeTool({
    id: "compost",
    name: "Compost Calculator",
    title: "Compost Calculator – Cubic Yards & Bags",
    path: "/compost-calculator/",
    group: "garden",
    purpose: "Turn a lawn or garden area and a thin layer into yards and bags of compost.",
    description: "Calculate compost in cubic feet, cubic yards, and bags from area and depth.",
    blurb: "Compost in cubic yards and bags.",
    keywords: "compost lawn garden bags",
    before: "500 sq ft at 1 in deep, in 1 cu ft bags.",
    after: "41.667 cu ft, 1.543 cu yd, 42 bags.",
    length: 1, width: 1, depth: 1, bags: true, bag: 1, tons: false,
    areas: { shapes: ["area", "rect", "circle", "triangle"], initial: [{ shape: "area", areaFt2: 500 }] },
    related: ["soil", "mulch", "sand", "seed"],
    backlinks: [{ href: "/potting-mix-calculator/", name: "Potting Mix Calculator" }],
    faqs: [
      { q: "How many bags cover 500 sq ft at 1 in?", a: "41.667 cubic feet, 1.543 cubic yards, and 42 bags of 1 cu ft." },
      { q: "Can I enter a bed instead of a square-foot total?", a: "Yes. Change Shape to Rectangle, Circle, or Triangle." },
      { q: "Does this estimate weight?", a: "No. Compost on this page is cubic yards and bags." },
    ],
  }),
  {
    id: "cubic-yard",
    name: "Cubic Yard Calculator",
    title: "Cubic Yard Calculator – Feet, Inches or Meters to Yards",
    path: "/cubic-yard-calculator/",
    group: "volume",
    purpose: "Convert a length, width, and depth into cubic yards.",
    description: "Convert feet, inches, or meters into cubic feet, cubic yards, and cubic meters.",
    blurb: "Feet, inches, or meters into cubic yards.",
    keywords: "cubic yard volume convert",
    before: "15 ft by 10 ft by 6 in.",
    after: "75 cu ft, 2.778 cu yd, 2.124 m³.",
    boxes: { lengthKind: "ft", widthKind: "ft", heightKind: "in", cap: true, initial: [{ lengthFt: 15, widthFt: 10, heightIn: 6 }] },
    fields: [],
    related: ["cubic-feet", "tons", "gravel", "mulch"],
    faqs: [
      { q: "What is 15 ft by 10 ft by 6 in?", a: "75 cubic feet, 2.778 cubic yards, and 2.124 cubic meters." },
      { q: "Which units can I type?", a: "Type 15, 6 in, 12 ft 6 in, 3.8 m, or 380 cm. A plain number uses the unit shown beside the field." },
      { q: "Are bags or tons included?", a: "No. This page is only the volume conversion." },
    ],
  },
  {
    id: "cubic-feet",
    name: "Cubic Feet Calculator",
    title: "Cubic Feet Calculator – Volume in ft³, yd³ & m³",
    path: "/cubic-feet-calculator/",
    group: "volume",
    purpose: "Find the volume of a box, planter, or room in cubic feet.",
    description: "Calculate cubic feet for a box or a room, and see cubic yards and cubic meters too.",
    blurb: "Box and room volume in cubic feet, yards, and meters.",
    keywords: "cubic feet box room volume",
    before: "A box 24 in by 18 in by 12 in.",
    after: "3 cu ft. A room 10 ft by 12 ft by 8 ft is 960 cu ft.",
    boxes: { lengthKind: "in", widthKind: "in", heightKind: "in", cap: false, initial: [{ lengthIn: 24, widthIn: 18, heightIn: 12 }] },
    fields: [],
    limits: "Each side can be up to 10,000 ft (3,048 m). Height can be more than 36 in on this page.",
    related: ["cubic-yard", "tons", "soil", "sand"],
    backlinks: [{ href: "/pond-volume-calculator/", name: "Pond Volume Calculator" }],
    faqs: [
      { q: "What is 24 by 18 by 12 in?", a: "3 cubic feet." },
      { q: "What is a 10 by 12 by 8 ft room?", a: "960 cubic feet. Type 10 ft, 12 ft, and 8 ft in the three fields." },
      { q: "Can the third side be taller than 36 in?", a: "Yes. On this page each side can be as long as 10,000 ft." },
    ],
  },
  {
    id: "tons",
    name: "Tons to Cubic Yards",
    title: "Tons to Cubic Yards Converter – Gravel, Sand & Soil",
    path: "/tons-to-cubic-yards/",
    group: "hardscape",
    purpose: "Convert a supplier's ton quote into cubic yards, or the other way around.",
    description: "Convert tons to cubic yards for gravel, sand, or soil using a density you can edit.",
    blurb: "Tons to cubic yards for gravel, sand, and soil.",
    keywords: "tons cubic yards gravel sand soil",
    before: "5 tons of gravel at 1.4 tons per cubic yard.",
    after: "3.571 cu yd.",
    fields: [
      { id: "tons", key: "shortTons", label: "Weight", kind: "ton", value: 5 },
      { id: "yards", key: "yd3", label: "Volume", kind: "yd3", value: 5 / 1.4, drives: "yards" },
      density(1.4, `Gravel starts at 1.4, sand at 1.35, and soil at 1.1 tons per cubic yard. ${SUPPLIER}`),
    ],
    related: ["gravel", "paver-base", "sand", "rock"],
    faqs: [
      { q: "How many yards is 5 tons of gravel?", a: "At 1.4 tons per cubic yard, 5 tons is 3.571 cubic yards." },
      { q: "Can I start from yards instead?", a: "Yes. Edit Volume and the weight updates. Edit Weight and the volume updates." },
      { q: "Which densities can I use?", a: "None are priced. Density starts at gravel, 1.4. Sand is often near 1.35 and soil near 1.1. Type the supplier's number." },
    ],
  },
  {
    id: "sod",
    name: "Sod Calculator",
    title: "Sod Calculator – Square Feet, Pieces & Pallets",
    path: "/sod-calculator/",
    group: "garden",
    purpose: "Turn a lawn area into sod pieces and pallets.",
    description: "Calculate sod in square feet, pieces, and pallets from your area and the piece size.",
    blurb: "Sod in square feet, pieces, and pallets.",
    keywords: "sod lawn pieces pallets",
    before: "1,000 sq ft, 5% extra, pieces 16 in by 24 in, 450 sq ft per pallet.",
    after: "1,050 sq ft, 394 pieces, 3 pallets.",
    fields: [
      { id: "area", key: "areaFt2", label: "Lawn area", kind: "area", value: 1000 },
      waste(5),
      { id: "pieceL", key: "pieceLIn", label: "Piece length", kind: "in", value: 16 },
      { id: "pieceW", key: "pieceWIn", label: "Piece width", kind: "in", value: 24 },
      { id: "pallet", key: "palletFt2", label: "Pallet coverage", kind: "coverage", value: 450, hint: SUPPLIER },
    ],
    related: ["seed", "mulch", "soil", "compost"],
    faqs: [
      { q: "What does 1,000 sq ft of sod become?", a: "With 5% extra, 1,050 sq ft. That is 394 pieces of 16 by 24 in, and 3 pallets at 450 sq ft each." },
      { q: "What if the pallet is a different size?", a: `Change Pallet coverage. ${SUPPLIER}` },
      { q: "Are the pieces a fixed product?", a: "No. Length and width start at 16 in by 24 in. Change them to the pieces your supplier sells." },
    ],
  },
  {
    id: "seed",
    name: "Grass Seed Calculator",
    title: "Grass Seed Calculator – Pounds of Seed for Your Lawn",
    path: "/grass-seed-calculator/",
    group: "garden",
    purpose: "Turn the rate on the seed bag into pounds for your lawn.",
    description: "Calculate pounds of grass seed from your lawn area and the rate printed on the bag.",
    blurb: "Pounds of grass seed from the rate on the bag.",
    keywords: "grass seed pounds lawn",
    before: "2,500 sq ft at 5 lb per 1,000 sq ft.",
    after: "12.5 lb of seed.",
    fields: [
      { id: "area", key: "areaFt2", label: "Lawn area", kind: "area", value: 2500 },
      { id: "rate", key: "rateLb", label: "Bag rate", kind: "rate", value: 5, hint: "Read the pounds per 1,000 sq ft on the bag. This site does not suggest a seed or a rate. Type a rate like 5." },
      { id: "bagLb", key: "bagLb", label: "Bag weight (lb)", kind: "number", value: "", optional: true, suffix: "lb", hint: "Optional. If you enter the bag weight, the result includes a bag count." },
    ],
    related: ["sod", "mulch", "soil", "compost"],
    faqs: [
      { q: "How many pounds cover 2,500 sq ft at 5 lb per 1,000?", a: "12.5 lb." },
      { q: "Where does the rate come from?", a: "From the bag in your hand. The 5 lb figure is only the filled-in example." },
      { q: "Can I get a bag count?", a: "Enter the bag weight in pounds. The page rounds the bag count up." },
    ],
  },
  {
    id: "fence",
    name: "Fence Calculator",
    title: "Fence Calculator – Posts, Rails & Pickets",
    path: "/fence-calculator/",
    group: "outdoor",
    purpose: "Count fence posts, rails, and pickets from the run you measured.",
    description: "Count wood fence posts, rails, and pickets from the fence length and the distance between posts.",
    blurb: "Posts, rails, and pickets for a wood fence.",
    keywords: "fence posts rails pickets",
    before: "100 ft run, posts 8 ft apart, pickets 5.5 in wide, no gap, 2 rails per section.",
    after: "13 sections, 14 posts, 26 rails, 219 pickets.",
    fields: [
      { id: "length", key: "lengthFt", label: "Fence length", kind: "ft", value: 100 },
      { id: "spacing", key: "spacingFt", label: "Distance between posts", kind: "ft", value: 8 },
      { id: "picket", key: "picketIn", label: "Picket width", kind: "in", value: 5.5 },
      { id: "gap", key: "gapIn", label: "Gap between pickets", kind: "in", value: 0, allowZero: true },
      { id: "rails", key: "rails", label: "Rails per section", kind: "integer", value: 2 },
    ],
    related: ["deck", "plywood", "board-foot", "linear"],
    faqs: [
      { q: "What does a 100 ft fence need in the example?", a: "13 sections, 14 posts, 26 rails, and 219 pickets." },
      { q: "How are posts counted?", a: "The run is divided by the distance you enter and rounded up to whole sections. Posts are one more than the sections." },
      { q: "What if the pickets have a gap?", a: "Type the gap. The picket count uses picket width plus that gap." },
    ],
  },
  {
    id: "deck",
    name: "Deck Board Calculator",
    title: "Deck Board Calculator – How Many Decking Boards You Need",
    path: "/deck-board-calculator/",
    group: "outdoor",
    purpose: "Count deck boards for the surface of a deck.",
    description: "Count decking boards from the deck size, board width, gap, and board length.",
    blurb: "How many decking boards cover the surface.",
    keywords: "deck boards decking",
    before: "12 ft across the boards and 16 ft along them, boards 5.5 in wide with a 0.125 in gap, 16 ft boards, 10% extra.",
    after: "26 rows, 26 boards before the extra, 29 boards to buy.",
    fields: [
      { id: "span", key: "spanFt", label: "Width to cover", kind: "ft", value: 12, hint: "The direction across the boards." },
      { id: "run", key: "runFt", label: "Board run", kind: "ft", value: 16, hint: "The direction the boards lie. The example runs them along 16 ft." },
      { id: "boardW", key: "boardIn", label: "Board width", kind: "in", value: 5.5 },
      { id: "gap", key: "gapIn", label: "Gap", kind: "in", value: 0.125, allowZero: true },
      { id: "boardL", key: "boardFt", label: "Board length", kind: "ft", value: 16 },
      waste(10),
      money("priceEach", "priceEach", "Price per board"),
    ],
    related: ["fence", "board-foot", "plywood", "linear"],
    faqs: [
      { q: "How many boards does the example need?", a: "26 rows across 12 ft. Each row is one 16 ft board, so 26 boards. With 10% extra, buy 29." },
      { q: "What is included?", a: "Deck boards only." },
      { q: "What if the run is longer than one board?", a: "The row is split into enough boards to cover the run, then the extra percent is added and the total is rounded up." },
    ],
  },
  {
    id: "roof",
    name: "Roofing Calculator",
    title: "Roofing Calculator – Roof Squares & Shingle Bundles",
    path: "/roofing-calculator/",
    group: "outdoor",
    purpose: "Turn the flat size of a roof and its pitch into squares and bundles.",
    description: "Estimate roof squares and shingle bundles from the plan size, pitch, and bundles per square.",
    blurb: "Roof squares and shingle bundles from plan size and pitch.",
    keywords: "roofing shingles squares bundles pitch",
    before: "A 40 ft by 30 ft plan, pitch 6/12, 10% extra, 3 bundles per square.",
    after: "Pitch factor 1.118. Roof area 1,341.6 sq ft. With extra, 1,475.8 sq ft, 14.76 squares, 45 bundles.",
    fields: [
      { id: "length", key: "lengthFt", label: "Plan length", kind: "ft", value: 40 },
      { id: "width", key: "widthFt", label: "Plan width", kind: "ft", value: 30 },
      { id: "pitch", key: "pitch", label: "Pitch", kind: "pitch", value: 6, suffix: "/12", allowZero: true, hint: "The rise over 12. A 6/12 pitch uses 6. From 0 to 24." },
      waste(10),
      { id: "bundles", key: "bundlesPerSquare", label: "Bundles per square", kind: "number", value: 3, hint: SUPPLIER },
    ],
    related: ["siding", "plywood", "deck", "fence"],
    backlinks: [{ href: "/roof-pitch-calculator/", name: "Roof Pitch Calculator" }],
    faqs: [
      { q: "What does a 40 by 30 ft roof at 6/12 need?", a: "The pitch factor is 1.118. The roof is 1,341.6 sq ft. With 10% extra that is 1,475.8 sq ft, 14.76 squares, and 45 bundles." },
      { q: "What is a square?", a: "One square is 100 square feet of roof." },
      { q: "What if the bundle count on the wrapper is different?", a: `Change Bundles per square. It starts at 3. ${SUPPLIER}` },
    ],
  },
  {
    id: "siding",
    name: "Siding Calculator",
    title: "Siding Calculator – Square Feet & Squares of Siding",
    path: "/siding-calculator/",
    group: "outdoor",
    purpose: "Estimate siding from the wall perimeter and height, after doors and windows.",
    description: "Calculate siding in square feet and squares after subtracting doors and windows.",
    blurb: "Siding in square feet and squares.",
    keywords: "siding squares walls",
    before: "140 ft around the house, walls 9 ft high, 2 doors and 8 windows, 10% extra.",
    after: "1,100 sq ft after openings. With extra, 1,210 sq ft, or 12.1 squares.",
    fields: [
      { id: "perimeter", key: "perimeterFt", label: "Wall perimeter", kind: "ft", value: 140 },
      { id: "height", key: "heightFt", label: "Wall height", kind: "ft", value: 9 },
      { id: "doors", key: "doors", label: "Doors", kind: "integer", value: 2, allowZero: true },
      { id: "doorArea", key: "doorFt2", label: "Area of one door", kind: "area", value: 20 },
      { id: "windows", key: "windows", label: "Windows", kind: "integer", value: 8, allowZero: true },
      { id: "windowArea", key: "windowFt2", label: "Area of one window", kind: "area", value: 15 },
      waste(10),
      { id: "coverage", key: "coverageFt2", label: "Coverage per box", kind: "coverage", value: "", optional: true, hint: "Optional. Leave blank to skip the box count. If you fill it in, use the number on the box." },
    ],
    related: ["roof", "plywood", "fence", "deck"],
    faqs: [
      { q: "What does the example wall need?", a: "140 ft × 9 ft is 1,260 sq ft. Two doors at 20 sq ft and eight windows at 15 sq ft leave 1,100 sq ft. With 10% extra, buy 1,210 sq ft, or 12.1 squares." },
      { q: "When do boxes show up?", a: "Enter the coverage printed on the box. Until then, the result stays in square feet and squares." },
      { q: "What is a square of siding?", a: "100 square feet." },
    ],
  },
  {
    id: "board-foot",
    name: "Board Foot Calculator",
    title: "Board Foot Calculator – Lumber Board Feet & Cost",
    path: "/board-foot-calculator/",
    group: "outdoor",
    purpose: "Turn board size and a piece count into board feet.",
    description: "Calculate lumber board feet from thickness, width, length, and piece count, with an optional price.",
    blurb: "Board feet and an optional cost from your price.",
    keywords: "board foot lumber bf",
    before: "2 in by 6 in, 8 ft long, 10 pieces.",
    after: "8 board feet each, 80 board feet in total.",
    rows: { mode: "board", initial: [{ thicknessIn: 2, widthIn: 6, lengthFt: 8, count: 10 }] },
    fields: [money("priceEach", "priceEach", "Price per board foot")],
    related: ["linear", "plywood", "deck", "fence"],
    faqs: [
      { q: "How many board feet are ten 2×6s at 8 ft?", a: "Each piece is 8 board feet. Ten pieces are 80 board feet." },
      { q: "What is the formula?", a: "Thickness in inches × width in inches × length in feet × pieces ÷ 12." },
      { q: "Can I add a price?", a: "Enter your price per board foot. Leave it blank to see only the quantity." },
    ],
  },
  {
    id: "plywood",
    name: "Plywood Calculator",
    title: "Plywood Calculator – How Many Sheets You Need",
    path: "/plywood-calculator/",
    group: "outdoor",
    purpose: "Count plywood sheets for a floor or a wall area.",
    description: "Calculate how many plywood sheets cover an area, including an extra percent.",
    blurb: "Plywood sheets for a floor or wall area.",
    keywords: "plywood sheets 4x8",
    before: "12 ft by 16 ft, 10% extra, 4×8 sheets.",
    after: "192 sq ft, 211.2 sq ft with extra, 7 sheets.",
    fields: [
      { id: "length", key: "lengthFt", label: "Length", kind: "ft", value: 12 },
      { id: "width", key: "widthFt", label: "Width", kind: "ft", value: 16 },
      { id: "sheet", key: "sheetFt2", label: "Sheet size", kind: "select", value: 32, options: [{ value: 32, label: "4×8 (32 sq ft)" }, { value: 40, label: "4×10 (40 sq ft)" }, { value: 48, label: "4×12 (48 sq ft)" }] },
      waste(10),
    ],
    related: ["board-foot", "deck", "linear", "siding"],
    backlinks: [{ href: "/cutting-list-calculator/", name: "Cutting List Calculator" }],
    faqs: [
      { q: "How many 4×8 sheets cover 12 by 16 ft?", a: "192 sq ft, plus 10%, is 211.2 sq ft. That is 7 sheets." },
      { q: "Can I switch sheet size?", a: "Yes. Choose 4×8, 4×10, or 4×12." },
      { q: "Does this lay the sheets out around openings?", a: "No. It divides the area by the sheet area and rounds up." },
    ],
  },
  {
    id: "linear",
    name: "Linear Feet Calculator",
    title: "Linear Feet Calculator – Total Length & Cost",
    path: "/linear-feet-calculator/",
    group: "outdoor",
    purpose: "Add up pieces of different lengths into one total.",
    description: "Add lumber pieces into total linear feet, with an optional price per foot.",
    blurb: "Total linear feet from a list of pieces.",
    keywords: "linear feet lumber length",
    before: "6 pieces at 8 ft, plus 4 pieces at 30 in.",
    after: "58 linear ft.",
    rows: { mode: "linear", initial: [{ count: 6, lengthFt: 8 }, { count: 4, lengthFt: 2.5, display: "30 in" }] },
    fields: [money("priceEach", "priceEach", "Price per linear foot")],
    related: ["board-foot", "fence", "plywood", "deck"],
    faqs: [
      { q: "What is 6 pieces of 8 ft plus 4 pieces of 30 in?", a: "48 ft plus 10 ft, which is 58 linear feet." },
      { q: "Can a row be in inches?", a: "Yes. Type 30 in, or 2.5 if the field is in feet." },
      { q: "How do I add another length?", a: "Press Add row. You can keep up to 20 rows." },
    ],
  },
  {
    id: "paint",
    name: "Paint Calculator",
    title: "Paint Calculator – Gallons of Paint for a Room",
    path: "/paint-calculator/",
    group: "interior",
    purpose: "Estimate paint for the walls of a room in gallons and quarts.",
    description: "Estimate gallons and quarts of wall paint from the room size, openings, coats, and can coverage.",
    blurb: "Gallons and quarts of paint for a room.",
    keywords: "paint gallons room walls",
    before: "A 12 ft by 14 ft room, walls 8 ft high, 1 door, 2 windows, 2 coats, 350 sq ft per gallon.",
    after: "366 sq ft of walls. 2.091 gallons, which is 2 gallons + 1 quart, or 3 gallons.",
    fields: [
      { id: "length", key: "lengthFt", label: "Room length", kind: "ft", value: 12 },
      { id: "width", key: "widthFt", label: "Room width", kind: "ft", value: 14 },
      { id: "height", key: "heightFt", label: "Wall height", kind: "ft", value: 8 },
      { id: "doors", key: "doors", label: "Doors", kind: "integer", value: 1, allowZero: true },
      { id: "doorArea", key: "doorFt2", label: "Area of one door", kind: "area", value: 20 },
      { id: "windows", key: "windows", label: "Windows", kind: "integer", value: 2, allowZero: true },
      { id: "windowArea", key: "windowFt2", label: "Area of one window", kind: "area", value: 15 },
      { id: "coats", key: "coats", label: "Coats", kind: "integer", value: 2 },
      { id: "coverage", key: "coverageFt2", label: "Coverage per gallon", labelMetric: "Coverage per liter", kind: "galCoverage", value: 350, hint: `Cans often list 250 to 400 sq ft. ${SUPPLIER}`, hintMetric: `Cans often list 6 to 10 m²/L. ${SUPPLIER}` },
    ],
    related: ["drywall", "wallpaper", "flooring", "tile"],
    backlinks: [{ href: "/gallery-wall-layout/", name: "Gallery Wall Layout" }],
    faqs: [
      { q: "How much paint does the example room need?", a: "The walls are 416 sq ft before openings and 366 sq ft after one door and two windows. Two coats need 2.091 gallons: 2 gallons and 1 quart, or 3 gallons if you only buy gallons." },
      { q: "Does this include the ceiling?", a: "No. It is the wall perimeter times the wall height, minus the doors and windows you enter." },
      { q: "What if the can lists a different coverage?", a: `Change Coverage per gallon. It starts at 350 sq ft. ${SUPPLIER}` },
    ],
  },
  {
    id: "tile",
    name: "Tile Calculator",
    title: "Tile Calculator – Tiles & Boxes Needed",
    path: "/tile-calculator/",
    group: "interior",
    purpose: "Count floor tiles and boxes from the room and the tile size.",
    description: "Calculate floor tiles and boxes from the room size, tile size, and tiles per box.",
    blurb: "Floor tiles and boxes, without counting grout joints.",
    keywords: "tile floor boxes",
    before: "10 ft by 12 ft, tiles 12 in by 24 in, 10% extra, 8 tiles per box.",
    after: "60 tiles before extra, 66 tiles with extra, 9 boxes.",
    fields: [
      { id: "length", key: "lengthFt", label: "Length", kind: "ft", value: 10 },
      { id: "width", key: "widthFt", label: "Width", kind: "ft", value: 12 },
      { id: "tileL", key: "tileLIn", label: "Tile length", kind: "in", value: 12 },
      { id: "tileW", key: "tileWIn", label: "Tile width", kind: "in", value: 24 },
      waste(10),
      { id: "perBox", key: "perBox", label: "Tiles per box", kind: "integer", value: 8 },
    ],
    related: ["flooring", "carpet", "paint", "drywall"],
    faqs: [
      { q: "How many 12 by 24 in tiles cover 10 by 12 ft?", a: "The floor is 120 sq ft and each tile is 2 sq ft, so 60 tiles. With 10% extra, buy 66 tiles, which is 9 boxes of 8." },
      { q: "Are grout joints removed from the count?", a: "The count divides the floor area by the tile area." },
      { q: "What if the box holds a different number?", a: "Change Tiles per box to the number on the carton." },
    ],
  },
  {
    id: "wallpaper",
    name: "Wallpaper Calculator",
    title: "Wallpaper Calculator – How Many Rolls You Need",
    path: "/wallpaper-calculator/",
    group: "interior",
    purpose: "Count wallpaper rolls from the room perimeter, using full strips.",
    description: "Estimate wallpaper rolls from the room perimeter, roll size, and pattern repeat.",
    blurb: "Wallpaper rolls from full-length strips.",
    keywords: "wallpaper rolls pattern repeat",
    before: "52 ft around the room, walls 8 ft high, rolls 20.5 in wide and 33 ft long, no pattern repeat.",
    after: "31 strips, 4 strips per roll, 8 rolls. A 21 in pattern repeat uses 3 strips per roll and 11 rolls.",
    fields: [
      { id: "perimeter", key: "perimeterFt", label: "Room perimeter", kind: "ft", value: 52 },
      { id: "height", key: "heightFt", label: "Wall height", kind: "ft", value: 8 },
      { id: "rollW", key: "rollWidthIn", label: "Roll width", kind: "in", value: 20.5 },
      { id: "rollL", key: "rollLengthFt", label: "Roll length", kind: "ft", value: 33 },
      { id: "repeat", key: "repeatIn", label: "Pattern repeat", kind: "in", value: 0, allowZero: true, hint: "Use 0 when the paper has no match. A repeat makes each strip longer." },
    ],
    related: ["paint", "drywall", "wainscot", "baseboard"],
    faqs: [
      { q: "How many rolls cover a 52 ft room at 8 ft high?", a: "You need 31 strips. A 33 ft roll holds 4 strips, so buy 8 rolls." },
      { q: "What changes with a 21 in pattern repeat?", a: "Each strip is treated as 8 ft plus 21 in. A roll then holds 3 strips, so the same room needs 11 rolls." },
      { q: "Are doors and windows subtracted?", a: "No. Strips run the full wall height, which keeps the count on the safe side." },
    ],
  },
  {
    id: "drywall",
    name: "Drywall Calculator",
    title: "Drywall Calculator – Sheets for Walls & Ceilings",
    path: "/drywall-calculator/",
    group: "interior",
    purpose: "Count drywall sheets for the walls and, if you include it, the ceiling.",
    description: "Count 4×8 and 4×12 drywall sheets for walls and an optional ceiling.",
    blurb: "Drywall sheets for walls and ceilings.",
    keywords: "drywall sheets ceiling",
    before: "A 12 ft by 14 ft room, walls 8 ft high, ceiling included, 10% extra.",
    after: "584 sq ft, 642.4 sq ft with extra, 21 sheets of 4×8, or 14 sheets of 4×12.",
    fields: [
      { id: "length", key: "lengthFt", label: "Room length", kind: "ft", value: 12 },
      { id: "width", key: "widthFt", label: "Room width", kind: "ft", value: 14 },
      { id: "height", key: "heightFt", label: "Wall height", kind: "ft", value: 8 },
      { id: "ceiling", key: "ceiling", label: "Include the ceiling", kind: "check", value: true },
      waste(10),
    ],
    related: ["paint", "insulation", "wallpaper", "tile"],
    backlinks: [
      { href: "/concrete-block-calculator/", name: "Concrete Block Calculator" },
      { href: "/stud-calculator/", name: "Stud Calculator" },
    ],
    faqs: [
      { q: "How many sheets does the example need?", a: "Walls are 416 sq ft and the ceiling is 168 sq ft, so 584 sq ft. With 10% extra, buy 21 sheets of 4×8 or 14 sheets of 4×12." },
      { q: "Can I leave the ceiling out?", a: "Uncheck Include the ceiling. The count uses the walls only." },
      { q: "Does this place sheets around doors?", a: "No. It divides the area by the sheet area and rounds up." },
    ],
  },
  {
    id: "flooring",
    name: "Flooring Calculator",
    title: "Flooring Calculator – Boxes of Laminate, Vinyl or Hardwood",
    path: "/flooring-calculator/",
    group: "interior",
    purpose: "Turn the coverage printed on the box into a box count.",
    description: "Calculate boxes of laminate, vinyl, or hardwood from the floor area and the box coverage.",
    blurb: "Boxes of laminate, vinyl, or hardwood.",
    keywords: "flooring laminate vinyl hardwood boxes",
    before: "15 ft by 20 ft, 10% extra, 22.5 sq ft per box.",
    after: "300 sq ft, 330 sq ft with extra, 15 boxes.",
    fields: [
      { id: "floorType", key: "floorType", label: "Floor type", kind: "select", value: "laminate", options: [{ value: "laminate", label: "Laminate" }, { value: "vinyl", label: "Vinyl" }, { value: "hardwood", label: "Hardwood" }] },
      { id: "length", key: "lengthFt", label: "Length", kind: "ft", value: 15 },
      { id: "width", key: "widthFt", label: "Width", kind: "ft", value: 20 },
      { id: "perBox", key: "perBox", label: "Coverage per box", kind: "coverage", value: 22.5, hint: "Use the square feet printed on the box." },
      waste(10, "From 0 to 50%. A diagonal layout is often counted with 15% extra."),
    ],
    related: ["carpet", "tile", "paint", "baseboard"],
    faqs: [
      { q: "How many boxes cover 15 by 20 ft?", a: "The floor is 300 sq ft. With 10% extra, 330 sq ft ÷ 22.5 sq ft per box is 15 boxes." },
      { q: "Do laminate, vinyl, and hardwood use different math?", a: "No. The type label changes. The box count uses the coverage you enter." },
      { q: "What extra percent should a diagonal layout use?", a: "The field starts at 10%. For a diagonal layout, 15% is a common allowance. You can type either number." },
    ],
  },
  {
    id: "carpet",
    name: "Carpet Calculator",
    title: "Carpet Calculator – Square Feet & Square Yards",
    path: "/carpet-calculator/",
    group: "interior",
    purpose: "Convert a room into the square yards carpet is sold by.",
    description: "Calculate carpet in square feet and square yards, with an extra percent and no seam layout.",
    blurb: "Carpet in square feet and square yards.",
    keywords: "carpet square yards",
    before: "12 ft by 15 ft, 10% extra.",
    after: "180 sq ft, 20 sq yd. With extra, 22 sq yd.",
    fields: [
      { id: "length", key: "lengthFt", label: "Length", kind: "ft", value: 12 },
      { id: "width", key: "widthFt", label: "Width", kind: "ft", value: 15 },
      waste(10),
    ],
    related: ["flooring", "tile", "paint", "baseboard"],
    faqs: [
      { q: "How many square yards is 12 by 15 ft?", a: "180 sq ft, which is 20 sq yd. With 10% extra, order 22 sq yd." },
      { q: "Does this plan seams?", a: "No. It is the room area converted to square yards, plus the extra percent." },
      { q: "How is a square yard related to square feet?", a: "Divide square feet by 9." },
    ],
  },
  {
    id: "insulation",
    name: "Insulation Calculator",
    title: "Insulation Calculator – Rolls or Bags Needed",
    path: "/insulation-calculator/",
    group: "interior",
    purpose: "Turn the coverage on the package into a package count.",
    description: "Calculate insulation packages from the area and the coverage printed on the package.",
    blurb: "Rolls or bags from the coverage on the package.",
    keywords: "insulation rolls bags coverage",
    before: "435 sq ft, a package that covers 40 sq ft, no extra.",
    after: "11 packages.",
    fields: [
      { id: "area", key: "areaFt2", label: "Area", kind: "area", value: 435 },
      { id: "perPack", key: "perPack", label: "Coverage per package", kind: "coverage", value: 40, hint: "Use the square feet printed on the package." },
      waste(0),
    ],
    related: ["drywall", "paint", "wallpaper", "flooring"],
    faqs: [
      { q: "How many packages cover 435 sq ft at 40 sq ft each?", a: "11 packages." },
      { q: "Where do I find the coverage?", a: "On the package. The 40 sq ft figure is the filled-in example." },
      { q: "What is the extra percent for?", a: "It starts at 0. Raise it only if you want to buy more than the printed coverage." },
    ],
  },
  {
    id: "wainscot",
    name: "Wainscoting Calculator",
    title: "Wainscoting Calculator – Panels, Sheets & Trim",
    path: "/wainscoting-calculator/",
    group: "interior",
    purpose: "Count wainscot panels, full sheets, and trim pieces.",
    description: "Count wainscoting panels, 4×8 sheets, and top and base trim from the wall length.",
    blurb: "Wainscot panels, sheets, and trim pieces.",
    keywords: "wainscoting panels trim",
    before: "46 ft of wall, a 3 ft door, panels 36 in high, 10% extra on the trim, 8 ft pieces.",
    after: "43 ft of open wall, 11 panels, 6 sheets, and 6 trim pieces for the top and 6 for the base.",
    fields: [
      { id: "length", key: "lengthFt", label: "Wall length", kind: "ft", value: 46 },
      { id: "door", key: "doorFt", label: "Door width", kind: "ft", value: 3, allowZero: true },
      { id: "panelH", key: "panelIn", label: "Panel height", kind: "in", value: 36 },
      waste(10, "Applied to the trim pieces. From 0 to 50%."),
      { id: "piece", key: "stickFt", label: "Trim piece length", kind: "ft", value: 8 },
    ],
    related: ["batten", "baseboard", "drywall", "paint"],
    faqs: [
      { q: "What does the 46 ft wall need?", a: "After a 3 ft door, 43 ft remains. That is 11 panels. A 4×8 sheet yields 2 panels at 36 in high, so buy 6 sheets. The top trim and the base trim each need 6 pieces of 8 ft after 10% extra." },
      { q: "How is a panel cut?", a: "Each panel is 4 ft wide. The 8 ft sheet is cut across the panel height." },
      { q: "Can the door be zero?", a: "Enter 0 if the wall has no door." },
    ],
  },
  {
    id: "batten",
    name: "Board and Batten Calculator",
    title: "Board and Batten Calculator – Spacing & Boards",
    path: "/board-and-batten-calculator/",
    group: "interior",
    purpose: "Count vertical boards and the gap between them for a board-and-batten wall.",
    description: "Lay out board and batten spacing and count the boards, including one or more horizontal boards.",
    blurb: "Board and batten gaps and board count.",
    keywords: "board and batten gap boards",
    before: "A wall 144 in wide and 8 ft high, boards 3.5 in wide, a 16 in gap, one horizontal board, 10% extra, 8 ft boards.",
    after: "9 vertical boards, a 14.0625 in gap (14 1/16 in), 84 ft of board, 92.4 ft with extra, 12 boards to buy.",
    fields: [
      { id: "wall", key: "wallIn", label: "Wall width", kind: "in", value: 144 },
      { id: "height", key: "heightFt", label: "Wall height", kind: "ft", value: 8 },
      { id: "batten", key: "battenIn", label: "Board width", kind: "in", value: 3.5 },
      { id: "gap", key: "gapIn", label: "Gap you want", kind: "in", value: 16, hint: "The result uses the smallest number of boards whose gap is no wider than this." },
      { id: "rails", key: "rails", label: "Horizontal boards", kind: "integer", value: 1, allowZero: true },
      { id: "boardL", key: "boardFt", label: "Board length", kind: "ft", value: 8 },
      waste(10),
    ],
    related: ["wainscot", "baseboard", "drywall", "paint"],
    faqs: [
      { q: "What does a 144 in wall need?", a: "9 vertical boards. The gap becomes 14.0625 in, which is 14 1/16 in. With one horizontal board the length is 84 ft, or 92.4 ft with 10% extra, which is 12 boards of 8 ft." },
      { q: "Why are there boards at both ends?", a: "The layout starts and ends with a board, then adds boards until the open gap is no wider than the gap you typed." },
      { q: "What does the horizontal board add?", a: "Each horizontal board adds one wall width to the total length. The example uses one." },
    ],
  },
  {
    id: "baseboard",
    name: "Baseboard Calculator",
    title: "Baseboard Calculator – Linear Feet & Pieces",
    path: "/baseboard-calculator/",
    group: "interior",
    purpose: "Find how many baseboard pieces a room needs after subtracting the door.",
    description: "Calculate baseboard in linear feet and in 8, 12, and 16 ft pieces.",
    blurb: "Baseboard length and piece counts.",
    keywords: "baseboard trim pieces",
    before: "A 12 ft by 14 ft room, one 3 ft door, 10% extra.",
    after: "49 ft after the door, 53.9 ft with extra, 7 pieces of 8 ft, or 4 pieces of 16 ft.",
    fields: [
      { id: "length", key: "lengthFt", label: "Room length", kind: "ft", value: 12 },
      { id: "width", key: "widthFt", label: "Room width", kind: "ft", value: 14 },
      { id: "door", key: "doorFt", label: "Door width", kind: "ft", value: 3, allowZero: true },
      waste(10),
    ],
    related: ["wainscot", "batten", "flooring", "paint"],
    faqs: [
      { q: "How much baseboard does a 12 by 14 ft room need?", a: "The perimeter is 52 ft. After a 3 ft door, 49 ft remains. With 10% extra, buy 53.9 ft: 7 pieces of 8 ft, or 4 pieces of 16 ft." },
      { q: "What about 12 ft pieces?", a: "The result lists 8, 12, and 16 ft pieces from the same length." },
      { q: "What if the room has more than one door?", a: "Enter the total door width you want removed. It cannot be longer than the perimeter." },
    ],
  },
];

function insertAfter(id, tools) {
  const index = TOOLS.findIndex((tool) => tool.id === id);
  TOOLS.splice(index + 1, 0, ...tools);
}

insertAfter("driveway", BATCH1_TOOLS.filter((tool) => tool.id === "asphalt"));
insertAfter("compost", BATCH1_TOOLS.filter((tool) => tool.id === "pond-volume" || tool.id === "potting-mix"));
insertAfter("roof", BATCH1_TOOLS.filter((tool) => tool.id === "roof-pitch"));
insertAfter("plywood", BATCH1_TOOLS.filter((tool) => tool.id === "cutting-list"));
insertAfter("drywall", BATCH1_TOOLS.filter((tool) => tool.id === "concrete-block" || tool.id === "stud" || tool.id === "gallery-wall"));

for (const tool of TOOLS) {
  if (tool.fieldsExtra) {
    tool.fields = [...tool.fieldsExtra, ...tool.fields];
    delete tool.fieldsExtra;
  }
  if (tool.batch1 && !tool.limits) {
    tool.limits = tool.fields?.some((field) => field.id === "waste")
      ? "Extra (%) can be from 0 to 30."
      : "";
  }
  if (!tool.limits) {
    const ids = new Set((tool.fields || []).map((field) => field.id));
    const bits = [];
    if (tool.areas || tool.boxes || tool.rows || ids.has("length") || ids.has("perimeter") || ids.has("span") || ids.has("wall")) {
      bits.push("A side can be up to 10,000 ft (3,048 m)");
    }
    if (ids.has("thickness") || ids.has("baseIn") || ids.has("sandIn") || ids.has("paverL")) {
      bits.push("A depth can be up to 36 in (91 cm)");
    }
    if (ids.has("waste")) bits.push("Extra (%) can be from 0 to 50%");
    if (ids.has("pitch")) bits.push("Pitch can be from 0 to 24");
    if (ids.has("tons")) bits.push("Weight can be up to 100,000 tons");
    tool.limits = bits.length ? `${bits.join(". ")}.` : "";
  }
  const ids = new Set((tool.fields || []).map((field) => field.id));
  const kinds = new Set((tool.fields || []).map((field) => field.kind));
  const productDefault = kinds.has("density") || kinds.has("coverage") || kinds.has("galCoverage") || kinds.has("rate")
    || ids.has("bag") || ids.has("pallet") || ids.has("perBox") || ids.has("perPack") || ids.has("sheet") || ids.has("bundles");
  if (productDefault) {
    tool.defaultsNote = tool.defaultsNote || "Defaults: the filled-in numbers are typical values. Check the product or supplier.";
  }
}

export function toolById(id) {
  return TOOLS.find((tool) => tool.id === id);
}

export function exampleInput(tool) {
  const input = { unit: "us" };
  if (tool.id === "asphalt") {
    input.areas = [{ lengthFt: 36, widthFt: 9 }];
    input.thicknessIn = 2;
    input.densityLbFt3 = 150;
    input.wastePct = 0;
    return input;
  }
  if (tool.id === "roof-pitch") {
    return { unit: "us", mode: "rise-run", riseFt: 6, runFt: 12, useSpan: false, spanFt: 24, angleDeg: 26.565, percentGrade: 50, ratioRise: 6, ratioRun: 12 };
  }
  if (tool.id === "concrete-block") {
    return {
      unit: "us",
      lengthFt: 16,
      heightFt: 8,
      blockLIn: 16,
      blockHIn: 8,
      openings: [{ widthFt: 4, heightFt: 8 }],
      wastePct: 0,
    };
  }
  if (tool.id === "gallery-wall") {
    return {
      unit: "us",
      wallWIn: 120,
      wallHIn: 96,
      cols: 3,
      rows: 2,
      gapIn: 3,
      centerIn: 60,
      dropIn: 4,
      frames: defaultFrames(3, 2, 16, 20),
    };
  }
  if (tool.id === "pond-volume") {
    return {
      unit: "us",
      ponds: [{ shape: "rect", lengthFt: 8, widthFt: 6, depthMode: "readings", readings: [1.5, 2, 2.5], depthFt: 2 }],
    };
  }
  if (tool.id === "stud") {
    return {
      unit: "us",
      lengthFt: 12,
      heightFt: 8,
      spacingIn: 16,
      extraStuds: 0,
      plateLayers: 3,
      boardFt: 8,
      wastePct: 0,
    };
  }
  if (tool.id === "cutting-list") {
    return {
      unit: "us",
      sheetWIn: 96,
      sheetHIn: 48,
      kerfIn: 0.125,
      trimIn: 0,
      rotate: false,
      parts: [{ w: 30, h: 23, count: 8 }],
    };
  }
  if (tool.id === "potting-mix") {
    return {
      unit: "us",
      groups: [{ shape: "rect", lengthIn: 20, widthIn: 10, depthIn: 8, qty: 2 }],
      existingCuIn: 0,
      bagFt3: 1,
      wastePct: 0,
      mix: [
        { name: "Base mix", ratio: 2, on: true },
        { name: "Compost", ratio: 1, on: true },
        { name: "Perlite", ratio: 1, on: true },
      ],
    };
  }
  if (tool.areas) input.areas = tool.areas.initial.map((area) => ({ ...area }));
  if (tool.boxes) {
    input.boxes = tool.boxes.initial.map((box) => {
      const copy = { ...box };
      if (copy.lengthIn != null) copy.lengthFt = copy.lengthIn / 12;
      if (copy.widthIn != null) copy.widthFt = copy.widthIn / 12;
      return copy;
    });
  }
  if (tool.rows) input.rows = tool.rows.initial.map((row) => ({ ...row }));
  for (const field of tool.fields) {
    if (!field.key || field.key === "project") continue;
    if (field.optional && field.value === "") continue;
    input[field.key] = field.value;
  }
  if (tool.id === "tons") input.edited = "tons";
  return input;
}

export function exampleResult(tool) {
  return evaluate(tool.id, exampleInput(tool));
}
