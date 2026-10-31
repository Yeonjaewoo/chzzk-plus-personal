import { useEffect, useState } from 'react';
import Checkbox from '../input/Checkbox/Checkbox';
import List from '../List/List';
import {
  CHAT_COLLECTOR_ENABLE,
  CHAT_COLLECTOR_ICON_ENABLE,
  CHAT_COLLECTOR_ROLES,
  CHAT_COLLECTOR_TARGET_USERS,
  CHAT_COLLECTOR_DEFAULT_ROLES,
} from '../../constants/storage';

export default function ChatCollectorSettings() {
  const [enabled, setEnabled] = useState(true);
  const [roles, setRoles] = useState<string[]>(CHAT_COLLECTOR_DEFAULT_ROLES);

  useEffect(() => {
    chrome.storage.local.get([CHAT_COLLECTOR_ENABLE, CHAT_COLLECTOR_ROLES], res => {
      if (res[CHAT_COLLECTOR_ENABLE] !== undefined) {
        setEnabled(Boolean(res[CHAT_COLLECTOR_ENABLE]));
      }
      if (res[CHAT_COLLECTOR_ROLES]) {
        setRoles(res[CHAT_COLLECTOR_ROLES]);
      }
    });

    const listener = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (CHAT_COLLECTOR_ENABLE in changes) {
        setEnabled(Boolean(changes[CHAT_COLLECTOR_ENABLE].newValue));
      }
      if (CHAT_COLLECTOR_ROLES in changes) {
        setRoles(changes[CHAT_COLLECTOR_ROLES].newValue || CHAT_COLLECTOR_DEFAULT_ROLES);
      }
    };

    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const toggleRole = (role: string) => {
    const nextRoles = roles.includes(role) ? roles.filter(r => r !== role) : [...roles, role];
    setRoles(nextRoles);
    chrome.storage.local.set({ [CHAT_COLLECTOR_ROLES]: nextRoles });
  };

  return (
    <>
      <Checkbox id={CHAT_COLLECTOR_ENABLE}>
        <div className="menu">
          <p className="menu-title">채팅 모아보기</p>
          <p className="menu-desc">스트리머·매니저·후원 채팅을 상단 분할 창에 모아서 표시 (Ctrl+Shift+K)</p>
        </div>
      </Checkbox>

      {enabled && (
        <>
          <Checkbox id={CHAT_COLLECTOR_ICON_ENABLE} className="depth-2">
            <div className="menu">
              <p className="menu-title">헤더 바로가기 아이콘 표시</p>
              <p className="menu-desc">채팅창 상단 바에 원클릭 모아보기 토글 아이콘 표시</p>
            </div>
          </Checkbox>

          <div
            className="form-group depth-2"
            onClick={e => {
              e.preventDefault();
              toggleRole('streamer');
            }}
            style={{ cursor: 'pointer' }}
          >
            <div className="menu">
              <p className="menu-title">스트리머 채팅 수집</p>
            </div>
            <input
              type="checkbox"
              className="form-switch-input"
              checked={roles.includes('streamer')}
              onChange={() => toggleRole('streamer')}
              id="role-streamer"
            />
            <label className="form-switch-label" htmlFor="role-streamer">
              Switch
            </label>
          </div>

          <div
            className="form-group depth-2"
            onClick={e => {
              e.preventDefault();
              toggleRole('manager');
            }}
            style={{ cursor: 'pointer' }}
          >
            <div className="menu">
              <p className="menu-title">매니저 채팅 수집</p>
            </div>
            <input
              type="checkbox"
              className="form-switch-input"
              checked={roles.includes('manager')}
              onChange={() => toggleRole('manager')}
              id="role-manager"
            />
            <label className="form-switch-label" htmlFor="role-manager">
              Switch
            </label>
          </div>

          <div
            className="form-group depth-2"
            onClick={e => {
              e.preventDefault();
              toggleRole('donation');
            }}
            style={{ cursor: 'pointer' }}
          >
            <div className="menu">
              <p className="menu-title">후원(치즈) 채팅 수집</p>
            </div>
            <input
              type="checkbox"
              className="form-switch-input"
              checked={roles.includes('donation')}
              onChange={() => toggleRole('donation')}
              id="role-donation"
            />
            <label className="form-switch-label" htmlFor="role-donation">
              Switch
            </label>
          </div>

          <div className="depth-2" style={{ padding: '4px 0 8px' }}>
            <List
              id={CHAT_COLLECTOR_TARGET_USERS}
              inputPlaceholder="추가할 시청자 닉네임"
              saveButtonText="추가"
            >
              <div className="menu" style={{ padding: '8px 16px' }}>
                <p className="menu-title">지정 유저 닉네임 수집</p>
                <p className="menu-desc">입력한 닉네임의 채팅을 모아보기에 항상 수집</p>
              </div>
            </List>
          </div>
        </>
      )}
    </>
  );
}
