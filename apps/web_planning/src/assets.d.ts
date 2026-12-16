declare module "*.txt?raw" { const text: string; export default text; }
declare module "*.mjs?raw" { const text: string; export default text; }
declare module "*.cjs?raw" { const text: string; export default text; }
declare module "*.ico?inline" { const asset: string | Uint8Array<ArrayBuffer>; export default asset; }
declare module "*.png?inline" { const asset: string | Uint8Array<ArrayBuffer>; export default asset; }
declare module "*.woff2?inline" { const asset: string | Uint8Array<ArrayBuffer>; export default asset; }
