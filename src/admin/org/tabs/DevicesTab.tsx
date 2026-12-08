import { useState } from 'react';
import { SubTabs, type OrgTabProps } from '../shared';
import AssetsSettings from './devices/AssetsSettings';
import RegisterAssets from './devices/RegisterAssets';
import LiveAssets from './devices/LiveAssets';

type Sub = 'settings' | 'register' | 'live';

export default function DevicesTab(props: OrgTabProps) {
  const [sub, setSub] = useState<Sub>('settings');
  return (
    <>
      <SubTabs<Sub> active={sub} onChange={setSub} tabs={[
        { id: 'settings', label: 'Device Settings' },
        { id: 'register', label: 'Registration' },
        { id: 'live', label: 'Monitor & Control' },
      ]} />
      {sub === 'settings' && <AssetsSettings {...props} />}
      {sub === 'register' && <RegisterAssets {...props} />}
      {sub === 'live' && <LiveAssets {...props} />}
    </>
  );
}
