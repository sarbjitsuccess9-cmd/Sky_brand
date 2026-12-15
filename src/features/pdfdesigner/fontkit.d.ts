declare module "@pdf-lib/fontkit" {
  const fontkit: { create: (data: Uint8Array | ArrayBuffer) => unknown };
  export default fontkit;
}
