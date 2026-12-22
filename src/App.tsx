import ActionBar from './components/ActionBar';
import AdjustDialog from './components/AdjustDialog';
import CropDialog from './components/CropDialog';
import Dropzone from './components/Dropzone';
import FileGrid from './components/FileGrid';
import OutputsPanel from './components/OutputsPanel';
import ProgressBar from './components/ProgressBar';
import Stages from './components/Stages';
import Toasts from './components/Toasts';
import { useStudio } from './lib/store';

function App() {
  const s = useStudio();
  return (
    <>
      <div className="wrap">
        <header className="top">
          <div className="logo" aria-hidden="true">⇄</div>
          <div>
            <h1>PDF ⇄ Image Studio</h1>
            <p>Turn PDF pages into images, compress them, and build a PDF again — every step optional.</p>
          </div>
          <span className="privacy-pill"><span className="dot" />100% in your browser · nothing uploaded</span>
        </header>

        {s.banner && <div id="banner" className="banner" role="alert">{s.banner}</div>}

        <Dropzone />
        <Stages />
        <FileGrid />
        <ActionBar />
        <ProgressBar />
        <OutputsPanel />
      </div>

      <CropDialog />
      <AdjustDialog />
      <Toasts />
    </>
  );
}

export default App;
