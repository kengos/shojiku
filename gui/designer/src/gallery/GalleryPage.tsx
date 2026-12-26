// The gallery page body: the panel rows, the rows of an item's unset fields, then
// the schema gallery.

import { PanelRowGallery } from './PanelRowGallery';
import { SchemaGallery } from './SchemaGallery';
import { UnsetValueGallery } from './UnsetValueGallery';

export function GalleryPage() {
  return (
    <>
      <PanelRowGallery />
      <UnsetValueGallery />
      <SchemaGallery />
    </>
  );
}
