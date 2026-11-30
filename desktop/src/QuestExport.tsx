import { useEffect, useRef, useState } from 'react';
import { request } from './api';
import type { QuestDetail } from './api';
import type { FlowDocument } from './flowModel';
import { renderFlowPng } from './flowPng';
import { prepareQuestReport } from './questReport';

export function QuestExport({ id, empty, disabled }: { id: string; empty: boolean; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const busy = useRef(false), active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function save(format: 'json' | 'png' | 'pdf') {
    if (busy.current) return;
    busy.current = true; setPending(true); setMessage(''); setError(''); setOpen(false);
    try {
      let result;
      if (format === 'json') result = await window.questWeaver.exportQuestFile(id);
      else {
        // A single repeatable-read snapshot; no further reads while generating the document.
        const snapshot = await request<{ quest: QuestDetail; flow: FlowDocument }>('GET', `/api/quests/${id}/workspace`);
        if (!active.current) return;
        if (format === 'png') {
          const bytes = await renderFlowPng(snapshot.flow, snapshot.quest.summary.gameName || '게임 미선택', snapshot.quest.summary.title || '제목 없는 퀘스트');
          result = await window.questWeaver.saveFlowPng(snapshot.quest.summary.title || '제목 없는 퀘스트', bytes);
        } else result = await window.questWeaver.saveQuestPdf(await prepareQuestReport(snapshot));
      }
      if (!active.current) return;
      if (result.status === 'error') setError(result.message);
      if (result.status === 'saved') { setMessage(format === 'json' ? '퀘스트 파일을 저장했습니다.' : format === 'png' ? 'PNG를 저장했습니다.' : 'PDF를 저장했습니다.'); }
    } catch { if (active.current) setError('내보내기를 완료하지 못했습니다. 저장된 데이터와 저장 위치를 확인하고 다시 시도하세요.'); }
    finally { busy.current = false; if (active.current) setPending(false); }
  }
  return <div className="quest-export quest-file-action">
    <button type="button" aria-expanded={open} disabled={disabled || pending} onClick={() => setOpen(!open)}>내보내기</button>
    {open && <div className="export-menu" role="group" aria-label="내보내기 형식" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <button type="button" aria-label="퀘스트 파일 (.json)" onClick={() => void save('json')}>퀘스트 파일 (.json)<small>백업·이동 후 QuestWeaver에서 다시 편집</small></button>
      <button type="button" aria-label="플로우 차트 (.png)" disabled={empty} onClick={() => void save('png')}>플로우 차트 (.png)<small>전체 차트를 이미지로 첨부</small></button>
      {empty && <small>작성된 단계가 없어 PNG를 내보낼 수 없습니다.</small>}
      <button type="button" aria-label="퀘스트 기획서 (.pdf)" onClick={() => void save('pdf')}>퀘스트 기획서 (.pdf)<small>원문·차트·기획 정보를 팀에 전달</small></button>
    </div>}
    {pending && <p role="status">내보내기 파일을 생성·저장하고 있습니다…</p>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}
