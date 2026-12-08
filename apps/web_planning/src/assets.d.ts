declare module "*.txt?raw" { const text: string; export default text; }
declare module "*.mjs?raw" { const text: string; export default text; }
declare module "*.cjs?raw" { const text: string; export default text; }
declare module "*.png" { const dataUrl: string; export default dataUrl; }
declare module "*.woff2" { const dataUrl: string; export default dataUrl; }
