'use strict';

// Deterministic seed dataset for the warehouse picking mini-program.
// All data is synthetic; no production customer or warehouse information.

const WAREHOUSES = [
  { id: 'WH01', name: '华东一号仓', city: '上海' },
  { id: 'WH02', name: '华南二号仓', city: '广州' },
];

const SKU_CATALOG = [
  { skuId: 'SKU-1001', name: '无糖苏打水 500ml', barcode: '6901001000011', unit: '瓶' },
  { skuId: 'SKU-1002', name: '燕麦牛奶 250ml', barcode: '6901001000028', unit: '盒' },
  { skuId: 'SKU-1003', name: '每日坚果 25g', barcode: '6901001000035', unit: '袋' },
  { skuId: 'SKU-1004', name: '全麦吐司 400g', barcode: '6901001000042', unit: '包' },
  { skuId: 'SKU-1005', name: '冷萃咖啡液 10条', barcode: '6901001000059', unit: '盒' },
  { skuId: 'SKU-1006', name: '低盐海苔脆 12g', barcode: '6901001000066', unit: '包' },
  { skuId: 'SKU-1007', name: '柠檬汁气泡水 330ml', barcode: '6901001000073', unit: '罐' },
];

const STATUS_CYCLE = ['pending', 'pending', 'picking', 'done', 'exception', 'pending'];
const CUSTOMERS = ['张*', '李*华', '王*', '陈*明', '赵*', '刘*洋'];

function buildOrders() {
  const orders = [];
  const baseTime = 1767225600000; // 2026-01-01T00:00:00Z
  for (const wh of WAREHOUSES) {
    for (let i = 0; i < 28; i += 1) {
      const id = `${wh.id}-P${String(1001 + i)}`;
      const status = STATUS_CYCLE[i % STATUS_CYCLE.length];
      const lineCount = 3 + (i % 3);
      const lines = [];
      let planTotal = 0;
      let pickedTotal = 0;
      for (let j = 0; j < lineCount; j += 1) {
        const sku = SKU_CATALOG[(i * 2 + j) % SKU_CATALOG.length];
        const planQty = 2 + ((i + j * 3) % 7);
        let pickedQty = 0;
        if (status === 'done') pickedQty = planQty;
        else if (status === 'picking' || status === 'exception') {
          pickedQty = Math.max(0, Math.min(planQty, (j === 0 ? planQty - 1 : Math.floor(planQty / 2))));
        }
        planTotal += planQty;
        pickedTotal += pickedQty;
        lines.push({
          skuId: sku.skuId,
          name: sku.name,
          barcode: sku.barcode,
          unit: sku.unit,
          planQty,
          pickedQty,
        });
      }
      orders.push({
        id,
        warehouse: wh.id,
        status,
        version: 1,
        priority: i % 5 === 0 ? 'urgent' : 'normal',
        customerName: CUSTOMERS[(i + (wh.id === 'WH02' ? 2 : 0)) % CUSTOMERS.length],
        planTotal,
        pickedTotal,
        claimedBy: status === 'picking' || status === 'done' ? 'op-seed' : null,
        updatedAt: baseTime + i * 60000,
        lines,
      });
    }
  }
  return orders;
}

module.exports = { WAREHOUSES, SKU_CATALOG, buildOrders };
