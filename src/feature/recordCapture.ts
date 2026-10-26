import CaptureButton from '../components/button/CaptureButton/CaptureButton';
import RecordButton from '../components/button/RecordButton/RecordButton';
import { createReactElement, unmountReactElement } from '../utils/dom';

export const RECORD_ROOT_ID = 'chzzk-plus-record-btns';
export const CAPTURE_ROOT_ID = 'chzzk-plus-capture-btns';

export type RecordCaptureSettings = {
  record: boolean;
  capture: boolean;
};

type ButtonSpec = {
  id: string;
  enabled: boolean;
  Component: () => JSX.Element;
};

/**
 * 플레이어 버튼 목록에 녹화·스크린샷 버튼을 (재)부착한다.
 *
 * - 이미 같은 위치에 있으면 아무것도 하지 않는다. (reconcile 반복 호출 안전)
 * - 설정이 꺼지면 React root 를 unmount 해서 녹화/키보드 리스너도 함께 정리한다.
 * - 플레이어 컨트롤이 아직 없으면 아무것도 하지 않고, 다음 reconcile 에서 다시 시도한다.
 */
export const mountRecordCaptureButtons = (parent: Element | null, settings: RecordCaptureSettings): void => {
  if (!parent) return;

  const specs: ButtonSpec[] = [
    { id: CAPTURE_ROOT_ID, enabled: settings.capture, Component: CaptureButton },
    { id: RECORD_ROOT_ID, enabled: settings.record, Component: RecordButton },
  ];

  for (const spec of specs) {
    const existing = document.getElementById(spec.id);

    if (!spec.enabled) {
      unmountReactElement(existing);
      continue;
    }

    if (existing && parent.contains(existing)) continue;

    unmountReactElement(existing);

    const root = document.createElement('div');
    root.id = spec.id;
    parent.prepend(root);
    createReactElement(root, spec.Component);
  }
};
