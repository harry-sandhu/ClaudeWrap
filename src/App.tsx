import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import PlatformPage from "./pages/PlatformPage";
import PasteIn from "./pages/PasteIn";
import WrappedView from "./pages/WrappedView";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/platform/:id" element={<PlatformPage />} />
      <Route path="/paste/:id" element={<PasteIn />} />
      <Route path="/wrapped" element={<WrappedView />} />
    </Routes>
  );
}
