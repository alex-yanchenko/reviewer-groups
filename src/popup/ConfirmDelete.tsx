export function ConfirmDelete({
  groupName,
  onCancel,
  onDelete,
}: {
  groupName: string;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const title = `Delete ${groupName}?`;
  return (
    <div className="confirm" role="dialog" aria-label={title}>
      <p className="confirm-text">{title}</p>
      <div className="confirm-actions">
        <button type="button" className="btn" onClick={onCancel} autoFocus>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onDelete}>
          Delete
        </button>
      </div>
    </div>
  );
}
