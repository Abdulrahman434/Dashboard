import { useState } from 'react';
import { SubTabs, type OrgTabProps } from '../shared';
import AssetsConfiguration from './services/AssetsConfiguration';
import BuilderSetting from './services/BuilderSetting';
import BuilderManager from './services/BuilderManager';
import ThirdPartyServices from './services/ThirdPartyServices';

type Sub = 'assets' | 'builder-setting' | 'builder-manager' | 'third-party';

export default function ServicesTab(props: OrgTabProps) {
  const [sub, setSub] = useState<Sub>('assets');
  return (
    <>
      <SubTabs<Sub> active={sub} onChange={setSub} tabs={[
        { id: 'assets', label: 'Assets Configuration' },
        { id: 'builder-setting', label: 'Builder Setting' },
        { id: 'builder-manager', label: 'Builder Manager' },
        { id: 'third-party', label: 'Third-party services' },
      ]} />
      {sub === 'assets' && <AssetsConfiguration {...props} />}
      {sub === 'builder-setting' && <BuilderSetting {...props} />}
      {sub === 'builder-manager' && <BuilderManager {...props} />}
      {sub === 'third-party' && <ThirdPartyServices {...props} />}
    </>
  );
}
