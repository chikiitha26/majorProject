import React, { useState } from "react";
import "./MyPDFs.css";
import {
  FaFilePdf,
  FaDownload,
  FaTrash,
  FaPlus,
  FaSortAmountUp,
  FaSortAmountDown,
} from "react-icons/fa";

export default function MyPDFs({
  pdfs = [],
  onRemove,
  onUpdateLabels,
}) {

  const [search, setSearch] = useState("");
  const [labels, setLabels] = useState([]);
  const [newLabel, setNewLabel] = useState("");
  const [selectedLabel, setSelectedLabel] = useState("All");

  // NEW: sorting state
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

  // NEW: comparator used before slicing, so sorting applies to the
  // full filtered list, not just whatever happened to land in the first 10
  const compareFn = (a, b) => {
    let result = 0;

    if (sortBy === "name") {
      result = a.name.localeCompare(b.name);
    } else if (sortBy === "size") {
      result = a.size - b.size;
    } else {
      // date: uploadedAt is used elsewhere as a display string, so we
      // fall back to a real timestamp field if present, else compare
      // the strings directly (works fine for ISO-formatted dates)
      const aTime = a.uploadedAtTs ?? new Date(a.uploadedAt).getTime() ?? 0;
      const bTime = b.uploadedAtTs ?? new Date(b.uploadedAt).getTime() ?? 0;
      result = aTime - bTime;
    }

    return sortOrder === "asc" ? result : -result;
  };


  const filteredPDFs = pdfs
    .filter((pdf)=>
      pdf.name
      .toLowerCase()
      .includes(search.toLowerCase())
    )
    .filter((pdf)=>
      selectedLabel === "All"
      ? true
      : pdf.labels?.includes(selectedLabel)
    )
    .sort(compareFn)
    .slice(0,10);



  if(pdfs.length===0){

    return(
      <div className="my-pdfs-container">

        <div className="my-pdfs-card empty">

          <FaFilePdf size={40}/>

          <h2>My PDFs</h2>

          <p>No PDFs uploaded yet.</p>

          <span>
            Go to Home and upload your first PDF.
          </span>

        </div>

      </div>
    );

  }



  return (

    <div className="my-pdfs-container">

      <div className="my-pdfs-card">


        <div className="pdf-header">

          <div>
            <h2>My PDFs</h2>

            <p>
              {pdfs.length} PDFs Uploaded
            </p>
          </div>


          <input
            className="pdf-search"
            placeholder="Search PDFs..."
            value={search}
            onChange={(e)=>setSearch(e.target.value)}
          />

        </div>



        {/* NEW: SORT BAR */}

        <div className="pdf-sort-bar">

          <label htmlFor="pdf-sort-select">
            Sort by
          </label>

          <select
            id="pdf-sort-select"
            value={sortBy}
            onChange={(e)=>setSortBy(e.target.value)}
          >
            <option value="date">Date uploaded</option>
            <option value="name">Name</option>
            <option value="size">Size</option>
          </select>

          <button
            type="button"
            className="icon-btn sort-toggle"
            onClick={toggleSortOrder}
            title={sortOrder==="asc" ? "Ascending" : "Descending"}
          >
            {
              sortOrder==="asc"
              ? <FaSortAmountUp/>
              : <FaSortAmountDown/>
            }
          </button>

        </div>



        {/* LABELS */}

        <div className="pdf-label-bar">


          <button
            className={
              selectedLabel==="All"
              ?"active-label":""
            }

            onClick={()=>
              setSelectedLabel("All")
            }
          >
            All
          </button>



          {
            labels.map(label=>(

              <button
                key={label}
                className={
                  selectedLabel===label
                  ?"active-label":""
                }

                onClick={()=>
                  setSelectedLabel(label)
                }
              >
                {label}
              </button>

            ))
          }



          <div className="create-label">

            <input
              placeholder="New label"
              value={newLabel}
              onChange={(e)=>
                setNewLabel(e.target.value)
              }
            />


            <button onClick={createLabel}>
              <FaPlus/>
            </button>

          </div>


        </div>




        <ul className="pdf-list">


        {
          filteredPDFs.map((pdf)=>{


            const fileUrl =
            URL.createObjectURL(pdf.file);



            return(

              <li
                key={pdf.id}
                className="pdf-item"
              >


                <FaFilePdf className="pdf-icon"/>



                <div className="pdf-info">


                  <h4>
                    {pdf.name}
                  </h4>


                  <p>
                    {(pdf.size/1024).toFixed(1)}
                    KB • {pdf.uploadedAt}
                  </p>



                  <div className="pdf-tags">

                    {
                      pdf.labels?.map(label=>(

                        <span key={label}>
                          {label}
                        </span>

                      ))
                    }

                  </div>



                  <select
                    onChange={(e)=>
                      onUpdateLabels &&
                      onUpdateLabels(
                        pdf.id,
                        e.target.value
                      )
                    }
                  >

                    <option>
                      Add label
                    </option>


                    {
                      labels.map(label=>(

                        <option key={label}>
                          {label}
                        </option>

                      ))
                    }


                  </select>



                </div>





                <a
                  href={fileUrl}
                  download={pdf.name}
                  className="icon-btn"
                >
                  <FaDownload/>
                </a>



                {
                  onRemove &&

                  <button
                    className="icon-btn delete"
                    onClick={()=>
                      onRemove(pdf.id)
                    }
                  >
                    <FaTrash/>
                  </button>
                }



              </li>

            );

          })
        }


        </ul>


        {
          pdfs.length>10 &&
          <p className="view-more">
            Showing latest 10 PDFs
          </p>
        }


      </div>

    </div>

  );
}