// In the app, Next types an imported image. This package typechecks on its own, so it names the
// same shape for the pictures it imports (the covers' generated map).
declare module "*.webp" {
  const image: { src: string; width: number; height: number; blurDataURL?: string };
  export default image;
}
