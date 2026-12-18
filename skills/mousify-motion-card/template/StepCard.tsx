/**
 * Mousify 动效步骤卡(Remotion 模板)
 *
 * 配色/字号与应用内自绘的卡**逐项对齐**(见 SKILL.md 的表):同一部片子里两种来源的卡
 * 不该看得出是两拨人做的。改文案,别改颜色。
 *
 * 渲染:
 *   npx remotion render src/index.ts StepCard out/card.mp4 \
 *     --props='{"step":2,"total":4,"title":"合并中文稿","body":"三段新内容按板块并入正式稿","evidence":"patch-notes-0.8.1-steam-zh.txt","before":"86 行","after":"100 行"}'
 */
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export type StepCardProps = {
  step?: number;
  total?: number;
  title: string;
  body?: string;
  evidence?: string;
  before?: string;
  after?: string;
};

const ACCENT = '#00d2d3';
const FONT = "'Microsoft YaHei', 'PingFang SC', 'Segoe UI', sans-serif";
const MONO = "'Cascadia Mono', 'Consolas', 'Microsoft YaHei', monospace";

export const StepCard: React.FC<StepCardProps> = ({ step, total, title, body, evidence, before, after }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  // ⚠ 所有 hook 都在这里一次算完。**不要**把它写成 useRise(n) 在 JSX 里按需调用 ——
  // 条件分支里的 hook 违反 React 的 Hooks 规则,Remotion 一渲就炸。
  const rise = (delay: number): React.CSSProperties => {
    const s = spring({ frame: frame - delay, fps, config: { damping: 200 } });
    return { opacity: s, transform: `translateY(${interpolate(s, [0, 1], [26, 0])}px)` };
  };

  // 元素依次入场:每个比上一个晚几帧,避免所有东西一起弹出来(那看着像 PPT 转场)。
  const rStep = rise(2), rTitle = rise(6), rRule = rise(8), rBody = rise(10);
  const rEv = rise(13), rBefore = rise(16), rArrow = rise(20), rAfter = rise(24);

  // 收尾淡出:最后 8 帧。卡是插进正片里的,硬切回画面会顿一下。
  const outFade = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // 顶部那道青色条从左往右扫出来,是这套卡的签名动作
  const barW = interpolate(spring({ frame, fps, config: { damping: 200 } }), [0, 1], [0, 100]);

  return (
    <AbsoluteFill style={{ background: 'linear-gradient(#111827, #0b0f19)', fontFamily: FONT, opacity: outFade }}>
      <div style={{ position: 'absolute', top: 0, left: 0, height: 6, width: `${barW}%`, background: ACCENT }} />

      {step && total ? (
        <div style={{ ...rStep, position: 'absolute', top: 104, width: '100%', textAlign: 'center', color: ACCENT, font: `600 30px ${FONT}` }}>
          步骤 {step} / {total}
        </div>
      ) : null}

      <div style={{ ...rTitle, position: 'absolute', top: 160, width: '100%', textAlign: 'center', color: '#fff', font: `700 88px ${FONT}` }}>
        {title}
      </div>

      <div style={{ position: 'absolute', top: 290, left: 810, width: 300, height: 2, background: '#2a3346', opacity: rRule.opacity }} />

      {body ? (
        <div style={{ ...rBody, position: 'absolute', top: 330, left: 260, width: 1400, textAlign: 'center', color: '#c9d1e3', font: `400 44px ${FONT}`, lineHeight: 1.5 }}>
          {body}
        </div>
      ) : null}

      {evidence ? (
        <div style={{ ...rEv, position: 'absolute', top: 470, width: '100%', textAlign: 'center', color: '#5b6680', font: `400 28px ${MONO}` }}>
          {evidence}
        </div>
      ) : null}

      {before && after ? (
        <div style={{ position: 'absolute', top: 560, left: 200, right: 200, display: 'flex', alignItems: 'center', gap: 40 }}>
          <Panel label="之前" text={before} rise={rBefore} />
          <div style={{ ...rArrow, color: ACCENT, font: '700 60px sans-serif' }}>→</div>
          <Panel label="之后" text={after} accent rise={rAfter} />
        </div>
      ) : null}

      <div style={{ position: 'absolute', bottom: 60, left: 140, color: '#3a4152', font: `400 26px ${FONT}` }}>
        Mousify · Agent-to-Video
      </div>
    </AbsoluteFill>
  );
};

const Panel: React.FC<{ label: string; text: string; accent?: boolean; rise: React.CSSProperties }> = ({ label, text, accent, rise }) => (
  <div style={{ ...rise, flex: 1, background: accent ? '#0d3b3c' : '#1a2030', borderLeft: `6px solid ${accent ? ACCENT : '#3a4152'}`, padding: '18px 28px', height: 130, boxSizing: 'border-box' }}>
    <div style={{ color: '#6b7590', font: `400 24px ${FONT}` }}>{label}</div>
    <div style={{ color: '#fff', font: `600 40px ${FONT}`, marginTop: 8 }}>{text}</div>
  </div>
);
