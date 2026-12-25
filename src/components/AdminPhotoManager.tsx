import { useState, useRef } from 'react';
import {
  Plus,
  Upload,
  Trash2,
  RefreshCw,
  Star,
  Pencil,
  Check,
  X,
  ImageOff,
  AlertCircle,
} from 'lucide-react';
import type { Hall, HallPhoto } from '../types';
import {
  MAX_IMAGE_FILE_SIZE_BYTES,
  formatFileSize,
  isAllowedImageFile,
} from '../lib/bookingUtils';
import { processImageFile } from '../lib/photoDb';
import { ConfirmDialog } from './ConfirmDialog';

interface PendingUpload {
  tempId: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  caption: string;
}

interface AdminPhotoManagerProps {
  halls: Hall[];
  photosByHall: Record<string, HallPhoto[]>;
  onUploadPhotos: (
    hallId: string,
    items: Array<{
      dataUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      width: number;
      height: number;
      caption: string;
    }>
  ) => Promise<void>;
  onReplacePhoto: (
    photo: HallPhoto,
    replacement: {
      dataUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      width: number;
      height: number;
    }
  ) => Promise<void>;
  onDeletePhoto: (photoId: string) => Promise<void>;
  onSetCoverPhoto: (hallId: string, photoId: string) => Promise<void>;
  onUpdateCaption: (photo: HallPhoto, caption: string) => Promise<void>;
}

export function AdminPhotoManager({
  halls,
  photosByHall,
  onUploadPhotos,
  onReplacePhoto,
  onDeletePhoto,
  onSetCoverPhoto,
  onUpdateCaption,
}: AdminPhotoManagerProps) {
  const [selectedHallId, setSelectedHallId] = useState(halls[0]?.id || '');
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Replacement preview state
  const [replaceTarget, setReplaceTarget] = useState<HallPhoto | null>(null);
  const [replacePreview, setReplacePreview] = useState<PendingUpload | null>(null);

  // Caption editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState('');

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<HallPhoto | null>(null);

  const addInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const activeHall = halls.find((h) => h.id === selectedHallId) || halls[0];
  const hallPhotos = activeHall ? photosByHall[activeHall.id] || [] : [];

  const handleHallSwitch = (hallId: string) => {
    setSelectedHallId(hallId);
    setPendingUploads([]);
    setErrorMsg('');
    setEditingId(null);
  };

  const handleAddFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setErrorMsg('');
    setIsProcessing(true);

    const files = Array.from(fileList);
    const rejected: string[] = [];
    const staged: PendingUpload[] = [];

    for (const file of files) {
      if (!isAllowedImageFile(file)) {
        rejected.push(`${file.name} (unsupported format — use JPG, JPEG, PNG, or WEBP)`);
        continue;
      }
      if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
        rejected.push(`${file.name} (exceeds 15 MB limit)`);
        continue;
      }
      try {
        const processed = await processImageFile(file);
        const defaultCaption = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        staged.push({
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: processed.dataUrl,
          width: processed.width,
          height: processed.height,
          sizeBytes: processed.sizeBytes,
          mimeType: processed.mimeType,
          caption: defaultCaption,
        });
      } catch {
        rejected.push(`${file.name} (could not read image)`);
      }
    }

    if (staged.length > 0) {
      setPendingUploads((prev) => [...prev, ...staged]);
    }
    if (rejected.length > 0) {
      setErrorMsg(`Skipped: ${rejected.join('; ')}`);
    }

    setIsProcessing(false);
    e.target.value = '';
  };

  const handleConfirmUpload = async () => {
    if (!activeHall || pendingUploads.length === 0) return;
    setIsUploading(true);
    setErrorMsg('');
    try {
      await onUploadPhotos(
        activeHall.id,
        pendingUploads.map((item) => ({
          dataUrl: item.previewUrl,
          fileName: item.file.name,
          mimeType: item.mimeType,
          sizeBytes: item.sizeBytes,
          width: item.width,
          height: item.height,
          caption: item.caption.trim() || `${activeHall.name} Photo`,
        }))
      );
      setPendingUploads([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const triggerReplace = (photo: HallPhoto) => {
    setReplaceTarget(photo);
    setErrorMsg('');
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  };

  const handleReplaceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !replaceTarget) return;

    if (!isAllowedImageFile(file)) {
      setErrorMsg('Please choose a JPG, JPEG, PNG, or WEBP image.');
      setReplaceTarget(null);
      return;
    }
    if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
      setErrorMsg('Replacement image exceeds the 15 MB limit.');
      setReplaceTarget(null);
      return;
    }

    setIsProcessing(true);
    try {
      const processed = await processImageFile(file);
      setReplacePreview({
        tempId: 'replace-preview',
        file,
        previewUrl: processed.dataUrl,
        width: processed.width,
        height: processed.height,
        sizeBytes: processed.sizeBytes,
        mimeType: processed.mimeType,
        caption: replaceTarget.caption,
      });
    } catch {
      setErrorMsg('Could not process replacement image.');
      setReplaceTarget(null);
    } finally {
      setIsProcessing(false);
      e.target.value = '';
    }
  };

  const handleConfirmReplace = async () => {
    if (!replaceTarget || !replacePreview) return;
    setIsUploading(true);
    try {
      await onReplacePhoto(replaceTarget, {
        dataUrl: replacePreview.previewUrl,
        fileName: replacePreview.file.name,
        mimeType: replacePreview.mimeType,
        sizeBytes: replacePreview.sizeBytes,
        width: replacePreview.width,
        height: replacePreview.height,
      });
      setReplaceTarget(null);
      setReplacePreview(null);
    } catch {
      setErrorMsg('Failed to replace photograph.');
    } finally {
      setIsUploading(false);
    }
  };

  if (!activeHall) return null;

  return (
    <div className="space-y-6">
      {/* Header & Hall Selector */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Hall Photo Galleries</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Upload, preview, replace, or delete photographs for each community hall. Supported formats: JPG, JPEG, PNG, WEBP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md">
            {halls.map((hall) => (
              <button
                key={hall.id}
                type="button"
                onClick={() => handleHallSwitch(hall.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  selectedHallId === hall.id
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900 border border-transparent'
                }`}
              >
                {hall.name} ({(photosByHall[hall.id] || []).length})
              </button>
            ))}
          </div>

          <input
            ref={addInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            multiple
            onChange={handleAddFilesSelected}
            className="hidden"
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleReplaceFileSelected}
            className="hidden"
          />

          <button
            type="button"
            disabled={isProcessing || isUploading}
            onClick={() => addInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Hall Photo
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pre-Upload Preview Queue */}
      {pendingUploads.length > 0 && (
        <div className="bg-[#D4AF37]/10 border border-[#D4AF37]/40 rounded-lg p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Ready to Upload ({pendingUploads.length} {pendingUploads.length === 1 ? 'photo' : 'photos'})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Preview your selected images and edit captions before publishing to {activeHall.name}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingUploads([])}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                Clear Queue
              </button>
              <button
                type="button"
                disabled={isUploading}
                onClick={handleConfirmUpload}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md"
              >
                <Upload className="w-3.5 h-3.5" />
                {isUploading ? 'Uploading...' : 'Upload to Gallery'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pendingUploads.map((item) => (
              <div
                key={item.tempId}
                className="bg-white border border-slate-200 rounded-md overflow-hidden"
              >
                <div className="relative aspect-[16/10] bg-slate-100">
                  <img
                    src={item.previewUrl}
                    alt={item.caption || item.file.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPendingUploads((prev) => prev.filter((p) => p.tempId !== item.tempId))
                    }
                    aria-label={`Remove ${item.file.name} from upload queue`}
                    className="absolute top-2 right-2 w-8 h-8 rounded-md bg-white/95 hover:bg-white text-slate-700 border border-slate-200 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-3 space-y-2">
                  <input
                    type="text"
                    value={item.caption}
                    onChange={(e) =>
                      setPendingUploads((prev) =>
                        prev.map((p) =>
                          p.tempId === item.tempId ? { ...p, caption: e.target.value } : p
                        )
                      )
                    }
                    placeholder="Photo caption (e.g., Main stage lighting)"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:border-[#D4AF37] focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                    {item.width}×{item.height} · {formatFileSize(item.sizeBytes)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Published Gallery */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold text-slate-900">
            {activeHall.name} — Uploaded Photographs
          </h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {hallPhotos.length} saved
          </span>
        </div>

        {hallPhotos.length === 0 ? (
          <div className="py-12 px-6 border border-dashed border-slate-300 rounded-lg text-center bg-slate-50/50">
            <div className="w-12 h-12 mx-auto rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-400 mb-3">
              <ImageOff className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              No photographs uploaded for {activeHall.name}
            </p>
            <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
              Customers currently see a simple placeholder. Click &ldquo;Add Hall Photo&rdquo; to select JPG, JPEG, PNG, or WEBP images from your computer or phone.
            </p>
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Hall Photo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {hallPhotos.map((photo) => {
              const isEditing = editingId === photo.id;
              return (
                <article
                  key={photo.id}
                  className="bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[16/10] bg-slate-100">
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || activeHall.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {photo.isCover && (
                      <div className="absolute top-2.5 left-2.5 px-2 py-1 text-[11px] font-semibold bg-[#0A192F] text-white rounded">
                        Cover Photo
                      </div>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col gap-3">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingCaption}
                          onChange={(e) => setEditingCaption(e.target.value)}
                          className="flex-1 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:border-[#D4AF37] focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateCaption(photo, editingCaption.trim() || `${activeHall.name} Photo`);
                            setEditingId(null);
                          }}
                          aria-label="Save caption"
                          className="w-8 h-8 rounded bg-[#0A192F] text-white flex items-center justify-center"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel caption edit"
                          className="w-8 h-8 rounded border border-slate-300 text-slate-600 flex items-center justify-center"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {photo.caption || activeHall.name}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5 truncate">
                            {photo.width}×{photo.height} · {formatFileSize(photo.sizeBytes)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(photo.id);
                            setEditingCaption(photo.caption);
                          }}
                          aria-label="Edit photo caption"
                          className="p-1.5 text-slate-400 hover:text-slate-700"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="mt-auto pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-3">
                        {!photo.isCover && (
                          <button
                            type="button"
                            onClick={() => onSetCoverPhoto(activeHall.id, photo.id)}
                            className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#AA851E]"
                          >
                            <Star className="w-3.5 h-3.5" />
                            Set Cover
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => triggerReplace(photo)}
                          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#AA851E]"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Replace
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(photo)}
                        className="inline-flex items-center gap-1 font-medium text-red-700 hover:text-red-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Replace Photo Preview Modal */}
      {replaceTarget && replacePreview && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setReplaceTarget(null);
            setReplacePreview(null);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 animate-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-slate-900">Confirm Photo Replacement</h3>
            <p className="text-sm text-slate-600 mt-1">
              Preview the new image before replacing &ldquo;{replaceTarget.caption}&rdquo;.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1.5">Current Photo</p>
                <div className="aspect-[16/10] rounded-md overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={replaceTarget.dataUrl}
                    alt="Current"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[#AA851E] mb-1.5">New Replacement</p>
                <div className="aspect-[16/10] rounded-md overflow-hidden border border-[#D4AF37] bg-slate-100">
                  <img
                    src={replacePreview.previewUrl}
                    alt="Replacement preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
                  {replacePreview.width}×{replacePreview.height} · {formatFileSize(replacePreview.sizeBytes)}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setReplaceTarget(null);
                  setReplacePreview(null);
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUploading}
                onClick={handleConfirmReplace}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md"
              >
                {isUploading ? 'Replacing...' : 'Replace Photo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Photo Confirmation */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Hall Photograph?"
        description={`"${deleteTarget?.caption || 'This photograph'}" will be permanently removed from the gallery and customer-facing website.`}
        confirmLabel="Delete Photo"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await onDeletePhoto(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
