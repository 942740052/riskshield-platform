/**
 * 传统业务 API（如零售交易、支付、工单系统）接入 RiskShield 示例
 */
import { RiskShieldClient } from '@riskshield/sdk';

const shield = new RiskShieldClient({
  baseUrl: process.env.RISKSHIELD_URL ?? 'http://127.0.0.1:4200',
  apiKey: process.env.RISKSHIELD_API_KEY ?? 'rs_live_retail_demo_key_2026',
  appCode: 'retail-trade-api',
  failStrategy: 'FAIL_OPEN',
});

async function checkoutOrder(order) {
  const decision = await shield.evaluate({
    scene: 'TRANSACTION',
    actor: {
      userId: order.userId,
      ip: order.ip,
      deviceId: order.deviceId,
    },
    attributes: {
      amount: order.amount,
      isNewDevice: order.isNewDevice,
      geoRisk: order.geoRisk,
    },
  });
  return decision;
}

checkoutOrder({
  userId: 'u_buyer_001',
  ip: '116.25.12.7',
  deviceId: 'dev_mobile_01',
  amount: 16800,
  isNewDevice: true,
  geoRisk: 'MEDIUM',
})
  .then((res) => console.log('交易反欺诈决策结果:', { action: res.action, score: res.riskScore, hits: res.hits }))
  .catch((err) => console.error(err));
