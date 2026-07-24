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
import { useLocalStorage } from "../../hooks/useLocalStorage";
import "./MyPDFsCard.css";

export default function MyPDFsCard({
  pdfs = [],
  onRemove,
  onUpdateLabels,
  onRemoveLabel,
  onDeleteLabel,
}) {
  const [search, setSearch] = useState("");

  // NEW: labels / folders — persisted so the list survives switching tabs
  // or reloading, same as pdfs themselves already do via sv-pdfs
  const [labels, setLabels] = useLocalStorage("sv-pdf-labels", []);
  const [newLabel, setNewLabel] = useState("");
  const [selectedLabel, setSelectedLabel] = useState("All");

  // NEW: sorting
  const [sortBy, setSortBy] = useState("date"); // "name" | "date" | "size"
  const [sortOrder, setSortOrder] = useState("desc"); // "asc" | "desc"

  const createLabel = () => {
    if (!newLabel.trim()) return;
    if (!labels.includes(newLabel)) {
      setLabels([...labels, newLabel]);
    }
    setNewLabel("");
  };

  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
  };

  // NEW: deletes a label everywhere — from the filter bar and from any
  // PDF currently tagged with it
  const deleteLabel = (label, e) => {
    e.stopPropagation(); // don't also trigger selecting the label
    setLabels((prev) => prev.filter((l) => l !== label));
    if (selectedLabel === label) setSelectedLabel("All");
    onDeleteLabel && onDeleteLabel(label);
  };

  const compareFn = (a, b) => {
    let result = 0;

    if (sortBy === "name") {
      result = a.name.localeCompare(b.name);
    } else if (sortBy === "size") {
      result = a.size - b.size;
    } else {
      // date: falls back to a real timestamp field if present,
      // otherwise parses uploadedAt as a date string
      const aTime = a.uploadedAtTs ?? new Date(a.uploadedAt).getTime() ?? 0;
      const bTime = b.uploadedAtTs ?? new Date(b.uploadedAt).getTime() ?? 0;
      result = aTime - bTime;
    }

    return sortOrder === "asc" ? result : -result;
  };

  const filteredPDFs = pdfs
    .filter((pdf) => pdf.name.toLowerCase().includes(search.toLowerCase()))
    .filter((pdf) =>
      selectedLabel === "All" ? true : pdf.labels?.includes(selectedLabel)
    )
    .sort(compareFn);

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
      {/* Header */}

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

      {/* NEW: Sort bar */}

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

      {/* NEW: Label / folder bar */}

      <div className="pdf-label-bar">
        <button
          className={selectedLabel === "All" ? "active-label" : ""}
          onClick={() => setSelectedLabel("All")}
        >
          All
        </button>

        {labels.map((label) => (
          <button
            key={label}
            className={
              "label-chip" +
              (selectedLabel === label ? " active-label" : "")
            }
            onClick={() => setSelectedLabel(label)}
          >
            {selectedLabel === label && (
              <FaCheck className="label-check" />
            )}
            {label}
            <span
              className="label-delete"
              role="button"
              title={`Delete label "${label}"`}
              onClick={(e) => deleteLabel(label, e)}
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

          <button onClick={createLabel}>
            <FaPlus />
          </button>
        </div>
      </div>

      {/* PDF List */}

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

                  {/* NEW: label tags + assign dropdown */}

                  <div className="pdf-tags">
                    {pdf.labels?.map((label) => (
                      <span
                        key={label}
                        role="button"
                        title={`Remove "${label}" from this PDF`}
                        onClick={() =>
                          onRemoveLabel && onRemoveLabel(pdf.id, label)
                        }
                      >
                        {label}
                        <FaTimes className="tag-remove-icon" />
                      </span>
                    ))}
                  </div>

                  <select
                    onChange={(e) =>
                      onUpdateLabels && onUpdateLabels(pdf.id, e.target.value)
                    }
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Add label
                    </option>

                    {labels.map((label) => (
                      <option key={label} value={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pdf-actions">
                <button
                  type="button"
                  className="pdf-download"
                  disabled
                  title="Download available after backend integration"
                >
                  <FaDownload />
                </button>

                {onRemove && (
                  <button
                    type="button"
                    className="pdf-remove"
                    title="Remove PDF"
                    onClick={() => onRemove(pdf.id)}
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