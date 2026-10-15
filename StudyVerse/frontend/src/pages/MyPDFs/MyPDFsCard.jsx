import React, { useState } from "react";
import {
  FaFilePdf,
  FaDownload,
  FaTrash,
  FaSearch,
  FaFolderOpen,
  FaPlus,
  FaSortAmountUp,
  FaSortAmountDown,
  FaCheck,
  FaTimes,
} from "react-icons/fa";
import "./MyPDFsCard.css";

export default function MyPDFsCard({
  pdfs = [],
  isLoading = false,
  loadError = null,
  labels = [], // [{ id, name }] — comes from Supabase via Home.jsx
  onCreateLabel,
  onRemove,
  onDownload,
  onUpdateLabels,
  onRemoveLabel,
  onDeleteLabel,
}) {

  const [search, setSearch] = useState("");

  const [newLabel, setNewLabel] = useState("");
  // "All" or a label name — filtering by name is fine since it's just
  // driving the UI, the actual API calls always use label ids.
  const [selectedLabel, setSelectedLabel] = useState("All");

  const [sortBy, setSortBy] = useState("date"); // "name" | "date" | "size"
  const [sortOrder, setSortOrder] = useState("desc"); // "asc" | "desc"

  const handleCreateLabel = () => {
    if (!newLabel.trim()) return;
    onCreateLabel && onCreateLabel(newLabel.trim());
    setNewLabel("");
  };

  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
  };

  // Deletes a label everywhere — from the filter bar and from every PDF
  // currently tagged with it. This hits the backend via Home.jsx, which
  // cascades the delete in the database too.
  const handleDeleteLabel = (label, e) => {
    e.stopPropagation(); // don't also trigger selecting the label
    if (selectedLabel === label.name) setSelectedLabel("All");
    onDeleteLabel && onDeleteLabel(label.id);
  };

  const compareFn = (a, b) => {
    let result = 0;

    if (sortBy === "name") {
      result = a.name.localeCompare(b.name);
    } else if (sortBy === "size") {
      result = a.size - b.size;
    } else {
      const aTime = a.uploadedAtTs ?? new Date(a.uploadedAt).getTime() ?? 0;
      const bTime = b.uploadedAtTs ?? new Date(b.uploadedAt).getTime() ?? 0;
      result = aTime - bTime;
    }

    return sortOrder === "asc" ? result : -result;
  };

  const filteredPDFs = pdfs
    .filter((pdf) => pdf.name.toLowerCase().includes(search.toLowerCase()))
    .filter((pdf) =>
      selectedLabel === "All"
        ? true
        : pdf.labels?.some((l) => l.name === selectedLabel)
    )
    .sort(compareFn);

  if (isLoading) {
    return (
      <div className="my-pdfs-card empty">
        <div className="empty-icon-circle">
          <FaFilePdf className="empty-icon" />
        </div>
        <h2>My PDFs</h2>
        <p>Loading your PDFs...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="my-pdfs-card empty">
        <div className="empty-icon-circle">
          <FaFilePdf className="empty-icon" />
        </div>
        <h2>My PDFs</h2>
        <p>{loadError}</p>
      </div>
    );
  }

  if (pdfs.length === 0) {
    return (
      <div className="my-pdfs-card empty">
        <div className="empty-icon-circle">
          <FaFolderOpen className="empty-icon" />
        </div>

        <h2>My PDFs</h2>

        <p>No PDFs uploaded yet.</p>

        <span>
          Upload your first PDF from the Home page to see it here.
        </span>
      </div>
    );
  }

  return (
    <div className="my-pdfs-card">
      <div className="pdf-header">
        <div className="title-box">
          <div className="title-icon">
            <FaFolderOpen />
          </div>

          <div>
            <h2>My PDFs</h2>

            <p>
              {pdfs.length} PDF
              {pdfs.length > 1 ? "s" : ""} Uploaded
            </p>
          </div>
        </div>

        <div className="search-box">
          <FaSearch className="search-icon" />

          <input
            type="text"
            placeholder="Search PDFs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="pdf-sort-bar">
        <label htmlFor="pdf-sort-select">Sort by</label>

        <select
          id="pdf-sort-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="date">Date uploaded</option>
          <option value="name">Name</option>
          <option value="size">Size</option>
        </select>

        <button
          type="button"
          className="sort-toggle"
          onClick={toggleSortOrder}
          title={sortOrder === "asc" ? "Ascending" : "Descending"}
        >
          {sortOrder === "asc" ? <FaSortAmountUp /> : <FaSortAmountDown />}
        </button>
      </div>

      <div className="pdf-label-bar">
        <button
          className={selectedLabel === "All" ? "active-label" : ""}
          onClick={() => setSelectedLabel("All")}
        >
          All
        </button>

        {labels.map((label) => (
          <button
            key={label.id}
            className={
              "label-chip" +
              (selectedLabel === label.name ? " active-label" : "")
            }
            onClick={() => setSelectedLabel(label.name)}
          >
            {selectedLabel === label.name && (
              <FaCheck className="label-check" />
            )}
            {label.name}
            <span
              className="label-delete"
              role="button"
              title={`Delete label "${label.name}"`}
              onClick={(e) => handleDeleteLabel(label, e)}
            >
              <FaTimes />
            </span>
          </button>
        ))}

        <div className="create-label">
          <input
            placeholder="New label"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
          />

          <button onClick={handleCreateLabel}>
            <FaPlus />
          </button>
        </div>
      </div>

      <ul className="pdf-list">
        {filteredPDFs.length === 0 ? (
          <div className="no-result">No PDFs found.</div>
        ) : (
          filteredPDFs.map((pdf) => (
            <li key={pdf.id} className="pdf-list-item">
              <div className="pdf-left">
                <FaFilePdf className="pdf-icon" />

                <div className="pdf-info">
                  <span className="pdf-name">{pdf.name}</span>

                  <span className="pdf-meta">
                    {(pdf.size / 1024).toFixed(1)} KB • {pdf.uploadedAt}
                  </span>

                  <div className="pdf-tags">
                    {pdf.labels?.map((label) => (
                      <span
                        key={label.id}
                        role="button"
                        title={`Remove "${label.name}" from this PDF`}
                        onClick={() =>
                          onRemoveLabel && onRemoveLabel(pdf.id, label.id)
                        }
                      >
                        {label.name}
                        <FaTimes className="tag-remove-icon" />
                      </span>
                    ))}
                  </div>

                  <select
                    onChange={(e) =>
                      onUpdateLabels &&
                      onUpdateLabels(pdf.id, Number(e.target.value))
                    }
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Add label
                    </option>

                    {labels.map((label) => (
                      <option key={label.id} value={label.id}>
                        {label.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pdf-actions">
                <button
                  type="button"
                  className="pdf-download"
                  title="Download PDF"
                  onClick={() => onDownload && onDownload(pdf.id)}
                >
                  <FaDownload />
                </button>

                {onRemove && (
                  <button
                    type="button"
                    className="pdf-remove"
                    title="Remove PDF"
                    onClick={() => {
                      const confirmed = window.confirm(
                        `Delete "${pdf.name}"? This cannot be undone.`
                      );
                      if (confirmed) {
                        onRemove(pdf.id);
                      }
                    }}
                  >
                    <FaTrash />
                  </button>
                )}
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}