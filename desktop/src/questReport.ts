import type { QuestDetail } from './api';
import type { FlowDocument } from './flowModel';
import { stepLabels } from './flowModel';
import { questPlanning } from './planning';
import { flowDrawing } from './flowPng';
export type Fields = [string, string][];
export type ReportChart = { bounds: { left: number; top: number; right: number; bottom: number };
  cards: { x: number; y: number; width: number; height: number; kind: string; lines: string[] }[];
  edges: { path: string; end: { x: number; y: number }; angle: number;
    label?: { x: number; y: number; width: number; height: number; text: string[] } }[] };
export type QuestReport = { title: string; fields: Fields; source?: string; chart?: ReportChart };

const compact = (fields: Fields) => fields.filter(([, value]) => value.trim());
export async function prepareQuestReport(snapshot: { quest: QuestDetail; flow: FlowDocument }): Promise<QuestReport> {
  const { quest, flow } = snapshot, p = questPlanning(quest.planning), s = quest.summary;
  const report: QuestReport = {
    title: s.title || '제목 없는 퀘스트',
    fields: compact([['게임', s.gameName || ''], ['지역', s.regionName || ''], ['작성자', quest.author || ''],
      ['작성 상태', s.writingState === 'DRAFT' ? '임시저장' : '등록'], ['기획 코드', p.code], ['챕터 / 그룹', p.chapter],
      ['선행 퀘스트 / 시작 조건', p.prerequisites], ['선택 퀘스트', p.optional ? '예' : '아니요'],
      ['완료 보상', p.rewards], ['기획 의도 / 배경', p.background]]),
    source: quest.body?.trim() ? quest.body : undefined,
  };
  if (flow.steps.length) {
    const drawing = await flowDrawing(flow, true);
    const ink = drawing.cards.map(c => ({ x: c.x - 2, y: c.y - 2, width: c.width + 4, height: c.height + 4 }));
    for (const line of drawing.lines) {
      if (line.label) ink.push({ x: line.label.x, y: line.label.y, width: line.label.width, height: line.label.height });
      let points = line.points;
      if (line.curve) {
        const p = [line.start, line.curve.startControl, line.curve.endControl, line.end];
        const at = (t: number) => ({ x: (1-t)**3*p[0].x+3*(1-t)**2*t*p[1].x+3*(1-t)*t*t*p[2].x+t**3*p[3].x,
          y: (1-t)**3*p[0].y+3*(1-t)**2*t*p[1].y+3*(1-t)*t*t*p[2].y+t**3*p[3].y });
        const times = Array.from({ length: 65 }, (_, i) => i / 64);
        for (const axis of ['x', 'y'] as const) {
          const a = -p[0][axis]+3*p[1][axis]-3*p[2][axis]+p[3][axis], b=2*(p[0][axis]-2*p[1][axis]+p[2][axis]), c=p[1][axis]-p[0][axis];
          if (Math.abs(a)<1e-10) { if (Math.abs(b)>1e-10) times.push(-c/b); }
          else { const d=b*b-4*a*c; if(d>=0) times.push((-b+Math.sqrt(d))/(2*a),(-b-Math.sqrt(d))/(2*a)); }
        }
        points = times.filter(t => t>=0 && t<=1).sort((a,b)=>a-b).map(at);
      }
      for (let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i];
        ink.push({ x: Math.min(a.x,b.x)-10, y: Math.min(a.y,b.y)-10, width: Math.abs(a.x-b.x)+20, height: Math.abs(a.y-b.y)+20 });
      }
    }
    const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const r of ink) {
      bounds.left = Math.min(bounds.left, r.x - 8); bounds.top = Math.min(bounds.top, r.y - 8);
      bounds.right = Math.max(bounds.right, r.x + r.width + 12); bounds.bottom = Math.max(bounds.bottom, r.y + r.height + 12);
    }
    report.chart = { bounds, cards: drawing.cards.map(c => ({ x: c.x, y: c.y, width: c.width, height: c.height,
      kind: stepLabels[c.kind], lines: c.lines })),
      edges: drawing.lines.map(l => ({ path: l.path, end: { x: l.end.x, y: l.end.y },
        angle: Math.atan2(l.end.y - l.endControl.y, l.end.x - l.endControl.x), label: l.label })) };
  }
  return report;
}
