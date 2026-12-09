"use client";
import type { ReactNode } from "react";
import type { useProductEditor } from "./use-product-editor";
import { PhotoPicker } from "../../../components/photo-picker";
import { Button, Card, Notice } from "../../../components/ui";
import styles from "./product-form.module.css";

function Gallery({
  title,
  images,
  remove,
  picker,
  disabled,
  reorder,
  mainImage,
  selectMain,
}: {
  title: string;
  images: string[];
  remove: (index: number) => void;
  picker: ReactNode;
  disabled: boolean;
  reorder: (from: number, to: number) => void;
  mainImage?: string;
  selectMain: (image: string) => void;
}) {
  return (
    <div className={styles.gallery}>
      <div className={styles.galleryHeading}>
        <h3>{title}</h3>
        <span>
          {images.length} {images.length === 1 ? "photo" : "photos"}
        </span>
      </div>
      <div className={styles.photoGrid}>
        {images.map((image, index) => (
          <div
            className={styles.photoTile}
            key={`${image.slice(-30)}:${index}`}
          >
            <div className={styles.photoPreview}>
              <img
                src={image}
                loading="lazy"
                decoding="async"
                alt={`${title} ${index + 1}`}
                className="w-full object-cover"
              />
            </div>
            <Button
              variant="secondary"
              className={styles.removePhoto}
              aria-label={`Remove photo ${index + 1}`}
              disabled={disabled}
              onClick={() => remove(index)}
            >
              ×
            </Button>
            <span className={styles.photoNumber}>
              {mainImage === image ? "Main image" : index + 1}
            </span>
            <div className={styles.photoActions}>
              <Button
                variant="secondary"
                disabled={disabled || index === 0}
                aria-label={`Move ${title} photo ${index + 1} earlier`}
                onClick={() => reorder(index, index - 1)}
              >
                Earlier
              </Button>
              <Button
                variant="secondary"
                disabled={disabled || index === images.length - 1}
                aria-label={`Move ${title} photo ${index + 1} later`}
                onClick={() => reorder(index, index + 1)}
              >
                Later
              </Button>
              <Button
                variant="secondary"
                disabled={disabled || mainImage === image}
                onClick={() => selectMain(image)}
              >
                {mainImage === image ? "Main image" : "Make main"}
              </Button>
            </div>
          </div>
        ))}
        {picker && <div className={styles.uploadTile}>{picker}</div>}
      </div>
      {!picker && (
        <p className="text-xs text-slate-500">Photo limit reached.</p>
      )}
    </div>
  );
}
export function ProductPhotos({
  state,
}: {
  state: ReturnType<typeof useProductEditor>;
}) {
  return (
    <>
      <Card>
        <div
          className={styles.galleryHeading}
          id="product-images"
          tabIndex={-1}
        >
          <h2 className="text-base font-bold text-slate-900">Product photos</h2>
          <span className={styles.photoCount}>{state.photoCount} / 12</span>
        </div>
        <p className="mb-5 mt-1 text-xs text-slate-500">
          Clear product photos work best. JPG, PNG or WebP. Up to 10 MB each.
        </p>
        {!state.mainImage && state.savedCover && (
          <div className="mb-4 flex items-center gap-3">
            <img
              src={state.savedCover}
              alt="Current main image"
              width={56}
              height={56}
              className="rounded border object-cover"
            />
            <span className="text-xs text-slate-500">Current main image</span>
          </div>
        )}
        {state.progress && <Notice>{state.progress}</Notice>}
        {state.fieldErrors.images && (
          <Notice error>{state.fieldErrors.images}</Notice>
        )}
        <Gallery
          title="General product photos"
          images={state.images}
          disabled={state.busy}
          mainImage={state.mainImage}
          selectMain={state.setMainImage}
          reorder={(from, to) =>
            state.setImages((previous) => reordered(previous, from, to))
          }
          remove={(index) =>
            state.setImages((previous) =>
              previous.filter((_, position) => position !== index),
            )
          }
          picker={
            state.images.length < 5 &&
            state.photoCount < 12 && (
              <PhotoPicker
                label="Add general photos"
                multiple
                disabled={state.busy}
                onFiles={(files, session) => state.photos(files, session)}
              />
            )
          }
        />
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Select Make main on any photo. Without a selection, your current main
          image is kept; new products use the first photo.
        </p>
        {state.colors.map((color, index) => (
          <div key={index} className="mt-5 border-t border-slate-100 pt-5">
            <Gallery
              title={`${color.name.trim() || `Color ${index + 1}`} photos`}
              images={color.images}
              disabled={state.busy}
              mainImage={state.mainImage}
              selectMain={state.setMainImage}
              reorder={(from, to) =>
                state.setColors((previous) =>
                  previous.map((entry, position) =>
                    position === index
                      ? { ...entry, images: reordered(entry.images, from, to) }
                      : entry,
                  ),
                )
              }
              remove={(imageIndex) =>
                state.setColors((previous) =>
                  previous.map((entry, position) =>
                    position === index
                      ? {
                          ...entry,
                          images: entry.images.filter(
                            (_, photoIndex) => photoIndex !== imageIndex,
                          ),
                        }
                      : entry,
                  ),
                )
              }
              picker={
                color.images.length < 4 &&
                state.photoCount < 12 && (
                  <PhotoPicker
                    label={`Add ${color.name || `color ${index + 1}`} photos`}
                    multiple
                    disabled={state.busy}
                    onFiles={(files, session) =>
                      state.photos(files, session, index)
                    }
                  />
                )
              }
            />
          </div>
        ))}
      </Card>
    </>
  );
}

export function reordered<T>(values: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= values.length || to >= values.length)
    return values;
  const result = [...values];
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}
