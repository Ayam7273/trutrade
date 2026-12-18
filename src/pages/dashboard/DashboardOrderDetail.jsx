import { useParams } from 'react-router-dom';
import ComingSoon from '../../components/dashboard/ComingSoon.jsx';
import OrderDetail from '../../components/dashboard/orders/OrderDetail.jsx';
import { orderDetailContent } from '../../data/dashboardContent';
import { useOrders, useOrdersStatus } from '../../lib/ordersApi';

export default function DashboardOrderDetail() {
  const { orderId } = useParams();
  const status = useOrdersStatus();
  const order = useOrders().find((item) => item.id === orderId);

  if (!order) {
    // Still loading — avoid flashing "not found" before orders arrive.
    if (status === 'loading') return null;
    return <ComingSoon title={orderDetailContent.notFoundTitle} body={orderDetailContent.notFound} />;
  }

  // key resets local UI state (open forms, messages) when switching orders.
  return <OrderDetail key={order.id} order={order} />;
}
