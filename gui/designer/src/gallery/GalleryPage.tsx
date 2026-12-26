// The gallery page body: the panel rows, then the schema gallery.

import { PanelRowGallery } from './PanelRowGallery';
import { SchemaGallery } from './SchemaGallery';

export function GalleryPage() {
  return (
    <>
      <PanelRowGallery />
      <SchemaGallery />
    </>
  );
}
