// Vite returns a file's text for imports that end in ?raw (used for docs/moments-spec).
declare module '*?raw' { const text: string; export default text; }
