export function ConfirmDelete({
  groupName,
  focusCancelOnMount,
  onCancel,
  onDelete,
}: {
  groupName: string;
  focusCancelOnMount: boolean;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const title = `Delete ${groupName}?`;
  return (
    <div className="confirm" role="dialog" aria-label={title}>
      <p className="confirm-text">{title}</p>
      <div className="confirm-actions">
        <button type="button" className="btn" onClick={onCancel} autoFocus={focusCancelOnMount}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onDelete}>
          Delete
        </button>
      </div>
    </div>
  );
}
