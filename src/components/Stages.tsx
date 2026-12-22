import { requestAllRenders } from '../lib/rendering';
import { scheduleLiveStats } from '../lib/stats';
import { bump, clearOutputs, state, usePagefold } from '../lib/store';
import type { PagefoldState } from '../lib/types';

export default function Stages() {
  const s: PagefoldState = usePagefold();
  const s1 = s.stage1;
  const s2 = s.stage2;
  const s3 = s.stage3;
  const fitMode = s.pageSize === 'fit';

  return (
    <section className="stages" aria-label="Conversion pipeline">
      <article className={'stage' + (s1 ? '' : ' off')} data-stage="1">
        <div className="stage-head">
          <span className="step-num">1</span>
          <h3 className="stage-title">PDF → Images</h3>
          <label className="switch" title="Toggle PDF to images">
            <input
              type="checkbox"
              id="stage1Toggle"
              aria-label="Enable PDF to images"
              checked={s1}
              onChange={(e) => {
                state.stage1 = e.target.checked;
                bump();
                if (state.stage1) requestAllRenders();
                clearOutputs();
                scheduleLiveStats();
              }}
            />
            <span className="slider" />
          </label>
        </div>
        <div className="stage-body">
          <div className="field-row">
            <label className="field"><span>Resolution</span>
              <select
                id="dpiSelect"
                value={s.renderDpi}
                disabled={!s1}
                onChange={(e) => {
                  state.renderDpi = Number(e.target.value) || 150;
                  clearOutputs();
                  if (state.stage1) requestAllRenders();
                  bump();
                  scheduleLiveStats();
                }}
              >
                <option value="96">96 DPI (screen)</option>
                <option value="150">150 DPI</option>
                <option value="200">200 DPI</option>
                <option value="300">300 DPI (print)</option>
              </select>
            </label>
            <label className="field"><span>Page image</span>
              <select
                id="renderFormatSelect"
                value={s.renderFormat}
                disabled={!s1}
                onChange={(e) => {
                  state.renderFormat = e.target.value === 'image/png' ? 'image/png' : 'image/jpeg';
                  clearOutputs();
                  if (state.stage1) requestAllRenders();
                  bump();
                  scheduleLiveStats();
                }}
              >
                <option value="image/jpeg">JPEG</option>
                <option value="image/png">PNG</option>
              </select>
            </label>
          </div>
        </div>
        <p className="stage-note">Renders each PDF page as an image. <strong>Off:</strong> PDFs pass through untouched and can still be merged as-is in step 3.</p>
      </article>

      <article className={'stage' + (s2 ? '' : ' off')} data-stage="2">
        <div className="stage-head">
          <span className="step-num">2</span>
          <h3 className="stage-title">Compress images</h3>
          <label className="switch" title="Toggle image compression">
            <input
              type="checkbox"
              id="stage2Toggle"
              aria-label="Enable image compression"
              checked={s2}
              onChange={(e) => {
                state.stage2 = e.target.checked;
                bump();
                clearOutputs();
                scheduleLiveStats();
              }}
            />
            <span className="slider" />
          </label>
        </div>
        <div className="stage-body">
          <div className="field-row">
            <label className="field"><span>Format</span>
              <select
                id="compFormatSelect"
                value={s.compFormat}
                disabled={!s2}
                onChange={(e) => {
                  state.compFormat = e.target.value === 'image/webp' ? 'image/webp' : 'image/jpeg';
                  clearOutputs();
                  scheduleLiveStats();
                }}
              >
                <option value="image/jpeg">JPEG</option>
                <option value="image/webp">WebP</option>
              </select>
            </label>
            <label className="field"><span>Max edge (px)</span>
              <input
                type="number"
                id="maxEdgeInput"
                min="16"
                step="1"
                placeholder="Original"
                inputMode="numeric"
                value={s.maxEdge}
                disabled={!s2}
                onChange={(e) => {
                  state.maxEdge = e.target.value;
                  clearOutputs();
                  scheduleLiveStats();
                }}
              />
            </label>
          </div>
          <label className="field"><span>Quality <span className="val" id="qualityVal">{s.quality}%</span></span>
            <input
              type="range"
              id="qualityRange"
              min="10"
              max="100"
              step="5"
              value={s.quality}
              disabled={!s2}
              onChange={(e) => {
                state.quality = Number(e.target.value) || 75;
                clearOutputs();
                scheduleLiveStats();
              }}
            />
          </label>
        </div>
        <p className="stage-note">Tick which images (or PDF pages) get re-encoded. If re-encoding ends up larger, the original is kept. <strong>Off:</strong> original bytes are used.</p>
      </article>

      <article className={'stage' + (s3 ? '' : ' off')} data-stage="3">
        <div className="stage-head">
          <span className="step-num">3</span>
          <h3 className="stage-title">Images → PDF</h3>
          <label className="switch" title="Toggle building a PDF">
            <input
              type="checkbox"
              id="stage3Toggle"
              aria-label="Enable building PDF"
              checked={s3}
              onChange={(e) => {
                state.stage3 = e.target.checked;
                bump();
                clearOutputs();
              }}
            />
            <span className="slider" />
          </label>
        </div>
        <div className="stage-body">
          <div className="field-row">
            <label className="field field-full"><span>PDF file name <span className="val">.pdf</span></span>
              <input
                type="text"
                id="pdfNameInput"
                value={s.pdfName}
                disabled={!s3}
                placeholder="result"
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => {
                  state.pdfName = e.target.value;
                  clearOutputs();
                }}
              />
            </label>
          </div>
          <div className="field-row">
            <label className="field"><span>Page size</span>
              <select
                id="pageSizeSelect"
                value={s.pageSize}
                disabled={!s3}
                onChange={(e) => {
                  const v = e.target.value;
                  state.pageSize = v === 'a4' ? 'a4' : v === 'letter' ? 'letter' : 'fit';
                  clearOutputs();
                }}
              >
                <option value="fit">Fit to image</option>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </select>
            </label>
            <label className="field"><span>Orientation</span>
              <select
                id="orientationSelect"
                value={s.orientation}
                disabled={!s3 || fitMode}
                onChange={(e) => {
                  const v = e.target.value;
                  state.orientation = v === 'portrait' ? 'portrait' : v === 'landscape' ? 'landscape' : 'auto';
                  clearOutputs();
                }}
              >
                <option value="auto">Auto (per image)</option>
                <option value="portrait">Portrait (semua)</option>
                <option value="landscape">Landscape (semua)</option>
              </select>
            </label>
          </div>
          <div className="field-row">
            <label className="field"><span>Margin (mm)</span>
              <input
                type="number"
                id="marginInput"
                min="0"
                max="50"
                step="1"
                value={s.marginMm}
                inputMode="numeric"
                disabled={!s3}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  state.marginMm = Number.isFinite(n) ? Math.max(0, n) : 0;
                  clearOutputs();
                }}
              />
            </label>
            <label className="field"><span>Fit mode</span>
              <select
                id="fitModeSelect"
                value={s.fitMode}
                disabled={!s3 || fitMode}
                onChange={(e) => {
                  state.fitMode = e.target.value === 'cover' ? 'cover' : 'contain';
                  clearOutputs();
                }}
              >
                <option value="contain">Contain (muat penuh)</option>
                <option value="cover">Cover (isi halaman)</option>
              </select>
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              id="autoLandscape"
              checked={s.autoLandscape}
              disabled={!s3 || fitMode || s.orientation !== 'auto'}
              onChange={(e) => {
                state.autoLandscape = e.target.checked;
                clearOutputs();
              }}
            />
            {' '}Auto landscape for wide images (hanya jika Orientation = Auto)
          </label>
        </div>
        <p className="stage-note">Combines all results into one PDF in the order shown. <strong>Off:</strong> you get the images (or passed-through PDFs) as downloads instead.</p>
      </article>
    </section>
  );
}
