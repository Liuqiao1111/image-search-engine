import React, { useState } from 'react';
import { Tabs } from 'antd';
import SupplyManagement from './SupplyManagement';
import DateBasedSupply from './DateBasedSupply';

const SupplyTabs: React.FC = () => {
  const [activeKey, setActiveKey] = useState<string>('product');

  const items = [
    {
      key: 'product',
      label: '按产品ID',
      children: <SupplyManagement />,
    },
    {
      key: 'date',
      label: '按日期',
      children: <DateBasedSupply />,
    },
  ];

  return (
    <div style={{ padding: '24px' }}>
      <h2 style={{ marginBottom: '16px' }}>供应跟踪</h2>
      <Tabs
        activeKey={activeKey}
        onChange={setActiveKey}
        items={items}
      />
    </div>
  );
};

export default SupplyTabs;
