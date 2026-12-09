import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5">
        <div
          className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
            destructive
              ? 'bg-[#FDECE9] text-[#E8412C] border border-[#E8412C]/30'
              : 'bg-[#E5ECD9] text-[#39462D] border border-[#9CAF88]/50'
          }`}
        >
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
        </div>
        <p className="text-sm text-[#52584D] leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-[#D8D2C2]">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] rounded-lg hover:bg-[#EBE6D8] transition-colors whitespace-nowrap shrink-0"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            destructive
              ? 'text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D]'
              : 'text-[#181A17] bg-[#9CAF88] hover:bg-[#7E9468]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
