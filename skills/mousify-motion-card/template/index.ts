/**
 * Remotion 入口。新建工程:
 *   npm create video@latest -- --template blank mousify-cards
 *   cd mousify-cards && 把本目录两个文件拷进 src/,然后
 *   npx remotion render src/index.ts StepCard out/card.mp4 --props='{"title":"…"}'
 *
 * 时长:3 秒 @30fps = 90 帧。改这里要**同时**改 add_insert 的 duration,
 * 两边对不上,卡要么定格在最后一帧,要么被切掉尾巴。
 */
import { Composition, registerRoot } from 'remotion';
import { StepCard } from './StepCard';

const Root: React.FC = () => (
  <>
    <Composition
      id="StepCard"
      component={StepCard}
      durationInFrames={90}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={{
        step: 2,
        total: 4,
        title: '合并中文稿',
        body: '补充稿的三段新内容按板块并入中文正式稿,标题下加了一行合并说明',
        evidence: 'patch-notes-0.8.1-steam-zh.txt',
        before: '86 行',
        after: '100 行',
      }}
    />
  </>
);

registerRoot(Root);
