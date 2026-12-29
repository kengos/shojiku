// The gallery page body: the keys still without a word, the panel rows, the rows
// of an item's unset fields, then the schema gallery.

import { PanelRowGallery } from './PanelRowGallery';
import { SchemaGallery } from './SchemaGallery';
import { UnsetValueGallery } from './UnsetValueGallery';
import { UnwordedKeys } from './UnwordedKeys';

export function GalleryPage() {
  return (
    <>
      <UnwordedKeys />
      <PanelRowGallery />
      <UnsetValueGallery />
      <SchemaGallery />
    </>
  );
}
