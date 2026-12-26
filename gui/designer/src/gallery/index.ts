// The `@shojiku/designer/gallery` subpath: the gallery a dev page mounts. Not
// part of the package's main API, so a host never sees it. The page body is
// exported as `SchemaGallery`, the name `designer-app/gallery/main.tsx` mounts.

export { GalleryPage as SchemaGallery } from './GalleryPage';
export {
  type GalleryCase,
  type GallerySection,
  type GalleryState,
  schemaGallery,
} from './gallerySections';
