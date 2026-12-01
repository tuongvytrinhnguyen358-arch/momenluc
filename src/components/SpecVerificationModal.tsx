import React, { useState } from 'react';
import { BookOpen, CheckCircle2, FlaskConical, Info, X } from 'lucide-react';
import {
  ASSUMED_DEFAULTS,
  LEARNING_SCENARIOS,
  MODEL_DIMENSIONS,
  SPEC_EVIDENCE_TABLE,
} from '../constants/physicsSpec';
import { LearningScenario } from '../types/simulation';

interface SpecVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyScenario: (scenario: LearningScenario) => void;
}

export const SpecVerificationModal: React.FC<SpecVerificationModalProps> = ({
  isOpen,
  onClose,
  onApplyScenario,
}) => {
  const [activeTab, setActiveTab] = useState<'scenarios' | 'sgk_qa' | 'evidence'>('scenarios');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="bg-slate-900 border border-slate-700/90 rounded-2xl w-full max-w-4xl max-h-[86vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Hướng dẫn Thí nghiệm Hình 18.1 SGK & Hồ sơ Đặc tả Khoa học
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tìm hiểu tác dụng làm quay của lực quanh trục O · đối chiếu OpenStax University Physics Vol. 1
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 pb-2 bg-slate-950/50 border-b border-slate-800">
          <button
            onClick={() => setActiveTab('scenarios')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'scenarios'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" />
              Kịch bản Thử nghiệm (Mục 10)
            </span>
          </button>
          <button
            onClick={() => setActiveTab('sgk_qa')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'sgk_qa'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              Trả lời Câu hỏi SGK Hình 18.1
            </span>
          </button>
          <button
            onClick={() => setActiveTab('evidence')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'evidence'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" />
              Bằng chứng & Tham số giả định (ASSUMED DEFAULT)
            </span>
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm text-slate-200">
          {activeTab === 'scenarios' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {LEARNING_SCENARIOS.map((sc) => (
                <div
                  key={sc.id}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="font-mono text-sky-400 font-semibold">{sc.code}</span>
                      <span className="font-mono">
                        {sc.placements.map((p) => `${p.count} quả → Lỗ ${p.holeId}`).join(' + ')}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-100">{sc.title}</h3>
                    <p className="text-xs text-slate-400 mt-1">{sc.shortDesc}</p>
                    <p className="text-xs text-slate-300 mt-2.5 leading-relaxed bg-slate-900/90 p-2.5 rounded-lg border border-slate-800/80">
                      {sc.scientificNote}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      onApplyScenario(sc);
                      onClose();
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500 hover:text-slate-950 text-sky-300 border border-sky-500/40 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Nạp cấu hình này lên bàn thí nghiệm 3D
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'sgk_qa' && (
            <div className="space-y-4">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-5 space-y-2">
                <div className="text-xs font-mono text-amber-400">
                  Câu hỏi 1 — SGK Hình 18.1 (Mục 1.1)
                </div>
                <h3 className="text-base font-bold text-slate-100">
                  1. Treo quả nặng vào vị trí nào thì thanh quay, vị trí nào thì thanh không quay?
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  • <strong>Vị trí làm thanh quay:</strong> Khi treo một quả nặng vào vị trí{' '}
                  <strong>A</strong> hoặc <strong>B</strong> (phía bên trái trục O) hoặc vị trí{' '}
                  <strong>C</strong> (phía bên phải trục O). Lúc này đường tác dụng của trọng lực không đi qua trục quay O (cánh tay đòn{' '}
                  <code className="text-sky-300">d &gt; 0</code>), nên lực tạo ra mômen lực{' '}
                  <code className="text-sky-300">M = F·d &gt; 0</code> làm quay thanh.
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  • <strong>Vị trí thanh KHÔNG quay:</strong> Khi treo quả nặng ngay tại vị trí{' '}
                  <strong>O</strong> (trục quay). Vì giá (đường tác dụng) của trọng lực đi thẳng qua trục quay O nên cánh tay đòn{' '}
                  <code className="text-amber-300">d = 0 m</code>, suy ra mômen lực{' '}
                  <code className="text-amber-300">M = F·0 = 0 N·m</code> — lực không có tác dụng làm quay thanh quanh O.
                </p>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-5 space-y-2">
                <div className="text-xs font-mono text-sky-400">
                  Câu hỏi 2 — SGK Hình 18.1 (Mục 1.1)
                </div>
                <h3 className="text-base font-bold text-slate-100">
                  2. Mô tả tác dụng làm quay của lực khi treo quả nặng vào điểm A, điểm C.
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  • <strong>Khi treo quả nặng vào điểm A (bên trái trục O):</strong> Trọng lực của quả nặng hướng thẳng đứng xuống dưới, kéo phần bên trái của thanh đi xuống và làm thanh quay{' '}
                  <strong className="text-emerald-300">ngược chiều kim đồng hồ (↺, quy ước dấu +)</strong> quanh trục O.
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  • <strong>Khi treo quả nặng vào điểm C (bên phải trục O):</strong> Trọng lực của quả nặng kéo phần bên phải của thanh đi xuống và làm thanh quay{' '}
                  <strong className="text-amber-300">thuận chiều kim đồng hồ (↻, quy ước dấu -)</strong> quanh trục O — ngược chiều với khi treo tại A.
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  • <strong>So sánh điểm A và điểm B:</strong> Cùng một quả nặng nhưng điểm A nằm xa trục O hơn điểm B (<code className="text-sky-300">d_A &gt; d_B</code>) nên mômen lực khi treo tại A lớn hơn tại B (<code className="text-sky-300">M_A &gt; M_B</code>), tác dụng làm quay mạnh hơn.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'evidence' && (
            <div className="space-y-4">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                <h3 className="text-xs font-bold text-slate-200 mb-2">
                  Bảng bằng chứng khoa học (Mục 3.4 SPEC — RESEARCH STATUS: PARTIAL)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3 font-mono">ID</th>
                        <th className="py-2 pr-3">Kết luận khoa học / Quan sát</th>
                        <th className="py-2 pr-3">Nguồn tham chiếu</th>
                        <th className="py-2 font-mono">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {SPEC_EVIDENCE_TABLE.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2 pr-3 font-mono text-sky-400">{row.id}</td>
                          <td className="py-2 pr-3 text-slate-200">{row.claim}</td>
                          <td className="py-2 pr-3 text-slate-400">{row.source}</td>
                          <td className="py-2 font-mono text-[11px] text-emerald-300 whitespace-nowrap">
                            {row.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                  <h4 className="text-xs font-bold text-amber-300 mb-1.5 font-mono">
                    MODEL DIMENSIONS — NOT REAL-WORLD MEASUREMENTS (Mục 6.4)
                  </h4>
                  <ul className="text-xs text-slate-300 space-y-1 font-mono">
                    <li>• Chiều dài thanh: {MODEL_DIMENSIONS.beamLength.toFixed(2)} đơn vị mô hình</li>
                    <li>• Bề rộng × Độ dày: {MODEL_DIMENSIONS.beamWidth} × {MODEL_DIMENSIONS.beamThickness} đơn vị</li>
                    <li>• Khoảng cách lỗ: {MODEL_DIMENSIONS.holeSpacing} đơn vị (17 lỗ cách đều)</li>
                    <li>• Đường kính quả nặng: {MODEL_DIMENSIONS.weightDiameter} đơn vị</li>
                  </ul>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                  <h4 className="text-xs font-bold text-sky-300 mb-1.5 font-mono">
                    ASSUMED DEFAULTS — THAM SỐ GIẢ ĐỊNH MÔ PHỎNG (Mục 9.1 & 12)
                  </h4>
                  <ul className="text-xs text-slate-300 space-y-1 font-mono">
                    <li>• Gia tốc trọng trường mặc định: g = {ASSUMED_DEFAULTS.gravityMps2} m/s²</li>
                    <li>• Khối lượng mỗi quả nặng mặc định: m = {ASSUMED_DEFAULTS.weightMassKg.toFixed(2)} kg (cho phép chỉnh)</li>
                    <li>• Bước lỗ quy đổi: Δx = {ASSUMED_DEFAULTS.holeSpacingMeters.toFixed(2)} m</li>
                    <li>• An toàn thực hành: Đặt giá trên mặt phẳng ổn định, tránh rơi quả nặng.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
