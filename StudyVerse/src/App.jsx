import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home/Home";
import Login from "./pages/Login/Login";
import MyPDFs from "./pages/MyPDFs/MyPDFs";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Default page */}
        <Route path="/" element={<Login />} />

        {/* Home page */}
        <Route path="/home" element={<Home />} />

        {/* My PDFs */}
        <Route path="/mypdfs" element={<MyPDFs />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;