import { UploadSimpleIcon } from "@phosphor-icons/react";

import { SAMPLE_IMAGES } from "#/entities/puzzle/index.ts";
import styles from "#/pages/puzzle-admin/ui/OtherPictures/OtherPictures.module.css";

type OtherPicturesProps = {
  current: string;
  uploadUrl: string | null;
  startAction: (form: FormData) => void;
  uploadAction: (form: FormData) => void;
  busy: boolean;
};

export const OtherPictures = ({
  current,
  uploadUrl,
  startAction,
  uploadAction,
  busy,
}: OtherPicturesProps) => {
  const pictures = [
    ...SAMPLE_IMAGES.map((sample) => ({ id: sample.id, label: sample.label, src: sample.thumb })),
    ...(uploadUrl === null ? [] : [{ id: "upload", label: "Your upload", src: uploadUrl }]),
  ].filter((picture) => picture.id !== current);

  return (
    <div className={styles.pictures}>
      <form action={startAction} className={styles.startForm}>
        {pictures.map((picture) => (
          <button
            key={picture.id}
            type="submit"
            name="image"
            value={picture.id}
            className={styles.picture}
            disabled={busy}
          >
            <img src={picture.src} alt="" className={styles.thumb} />
            <span className={styles.label}>{picture.label}</span>
          </button>
        ))}
      </form>
      <form
        action={uploadAction}
        className={pictures.length === 5 ? styles.uploadTileForm : styles.uploadForm}
      >
        <input type="hidden" name="image" value="upload" />
        <label className={pictures.length === 5 ? styles.uploadTile : styles.upload}>
          <input
            className={styles.input}
            type="file"
            name="file"
            accept="image/*"
            disabled={busy}
            onChange={(event) => {
              event.currentTarget.form?.requestSubmit();
            }}
          />
          <UploadSimpleIcon weight="bold" aria-hidden="true" />
          Use your own image
        </label>
      </form>
    </div>
  );
};
