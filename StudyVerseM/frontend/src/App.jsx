import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home/Home";
import Login from "./pages/Login/Login";
// import MyPDFsCard from "./pages/MyPDFs/MyPDFs";
import Summary from "./pages/Summary/Summary";
import Quiz from "./pages/Quiz/Quiz";
import Flashcards from "./pages/Flashcards/Flashcards";
import Tutor from "./pages/Tutor/Tutor";
import Interview from "./pages/Interview/Interview";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Default page */}
        <Route path="/" element={<Login />} />

        {/* Home page */}
        <Route path="/home" element={<Home />} />

        

         {/* AI Features */}
        <Route path="/summary" element={<Summary />} />
        <Route path="/quiz" element={<Quiz />} />
        <Route path="/flashcards" element={<Flashcards />} />
        <Route path="/tutor" element={<Tutor />} />
        <Route path="/interview" element={<Interview />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;