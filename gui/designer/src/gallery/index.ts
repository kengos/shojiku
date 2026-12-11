// The `@shojiku/designer/gallery` subpath: the schema gallery a dev page
// mounts. Not part of the package's main API, so a host never sees it.

export {
  type GalleryCase,
  type GallerySection,
  type GalleryState,
  schemaGallery,
} from './gallerySections';
export { SchemaGallery } from './SchemaGallery';
