export type ImageLayer = {
  id: string; name: string; data: string; on: boolean;
  placement: "background" | "foreground"; fit: "cover" | "contain" | "stretch";
  x: number; y: number; size: number; angle: number; opacity: number;
  blend: GlobalCompositeOperation;
};
export const imageLimit = 8;
export const imageByteLimit = 12 * 1024 * 1024;
export const imagePixelLimit = 32 * 1024 * 1024;
export function imageGeometry(layer: ImageLayer, iw: number, ih: number, width: number, height: number) {
  const scale = layer.fit === "cover" ? Math.max(width / iw, height / ih) : Math.min(width / iw, height / ih);
  return { x: width * (.5 + layer.x / 100), y: height * (.5 + layer.y / 100), width: (layer.fit === "stretch" ? width : iw * scale) * layer.size / 100, height: (layer.fit === "stretch" ? height : ih * scale) * layer.size / 100, angle: layer.angle * Math.PI / 180 };
}
export async function prepareLayerImage(file: File) {
  const formats: Record<string, string> = { jpg: "jpeg", jpeg: "jpeg", jfif: "jpeg", png: "png", webp: "webp", avif: "avif", heic: "heic", heif: "heif" };
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const type = /^image\/(png|jpeg|webp|avif|heic|heif)$/.test(file.type) ? file.type :
    Object.prototype.hasOwnProperty.call(formats, ext) ? "image/" + formats[ext] : "";
  if (!type) throw new Error("Choose a PNG, JPEG, WebP or AVIF image.");
  if (file.size > 64 * 1024 * 1024) throw new Error("Choose an image under 64 MB.");
  const source = file.slice(0, file.size, type);
  const url = URL.createObjectURL(source);
  const canvas = document.createElement("canvas");
  try {
    const photo = new Image();
    const heif = type.startsWith("image/hei");
    await new Promise<void>((resolve, reject) => {
      photo.onload = () => resolve();
      photo.onerror = () => reject(new Error(heif ? "This browser cannot open HEIC. Export as JPEG and try again." : "Cannot decode this image. Try exporting it as PNG or JPEG."));
      photo.src = url;
    });
    const w = photo.naturalWidth, h = photo.naturalHeight;
    let blob: Blob = source;
    if (heif || file.size > imageByteLimit || w * h > imagePixelLimit) {
      let scale = Math.min(1, 4096 / Math.max(w, h), Math.sqrt(12000000 / (w * h)));
      do {
        canvas.width = Math.max(1, Math.floor(w * scale));
        canvas.height = Math.max(1, Math.floor(h * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Cannot resize this image. Try a smaller copy.");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
        blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
          b => b ? resolve(b) : reject(new Error("Cannot resize this image.")),
          type === "image/jpeg" ? "image/jpeg" : "image/png", .94));
        scale *= .75;
      } while (blob.size > imageByteLimit);
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read image."));
      reader.readAsDataURL(blob);
    });
    return { data, converted: blob !== source, image: blob === source ? photo : await decodeLayerImage(data) };
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
export function decodeLayerImage(data: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => image.naturalWidth * image.naturalHeight > imagePixelLimit ? reject(new Error("Images must be smaller than 32 megapixels.")) : resolve(image);
    image.onerror = () => reject(new Error("Could not read this image. Use PNG, JPEG, WebP or AVIF."));
    image.src = data;
  });
}
export function drawImageLayers(ctx: CanvasRenderingContext2D, layers: ImageLayer[], images: Map<string, HTMLImageElement>, placement: ImageLayer["placement"], width: number, height: number) {
  for (const layer of layers) {
    const image = images.get(layer.data);
    if (!layer.on || layer.placement !== placement || !image) continue;
    const g = imageGeometry(layer, image.naturalWidth, image.naturalHeight, width, height);
    ctx.save(); ctx.globalAlpha = layer.opacity / 100; ctx.globalCompositeOperation = layer.blend;
    ctx.translate(g.x, g.y); ctx.rotate(g.angle); ctx.drawImage(image, -g.width / 2, -g.height / 2, g.width, g.height); ctx.restore();
  }
}
