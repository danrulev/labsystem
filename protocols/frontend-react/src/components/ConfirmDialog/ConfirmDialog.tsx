import Modal from '../Modal/Modal';
import styles from './ConfirmDialog.module.css';

interface ConfirmDialogProps {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  isOpen,
  title = 'Подтверждение',
  message,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <button className={styles.secondaryBtn} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button className={styles.dangerBtn} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className={styles.body}>{message}</div>
    </Modal>
  );
}