import { lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { VerifyPromptProvider } from './contexts/VerifyPromptContext.jsx';
import { CartProvider } from './contexts/CartContext.jsx';
import RequireAuth from './components/routing/RequireAuth.jsx';
import RequireRole from './components/routing/RequireRole.jsx';
import RoleGate from './components/routing/RoleGate.jsx';
import HomeRedirect from './components/routing/HomeRedirect.jsx';
import MarketplaceLayout from './components/marketplace/MarketplaceLayout.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Services from './pages/Services.jsx';
import Store from './pages/Store.jsx';
import Contact from './pages/Contact.jsx';
import Blog from './pages/Blog.jsx';
import Legal from './pages/Legal.jsx';
import { privacyContent, refundsContent, termsContent } from './data/legalContent';
import Login from './pages/Login.jsx';
import SignUp from './pages/SignUp.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import Welcome from './pages/Welcome.jsx';
import Marketplace from './pages/Marketplace.jsx';
import StoreFront from './pages/StoreFront.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Orders from './pages/Orders.jsx';
import CheckoutComplete from './pages/CheckoutComplete.jsx';
import DashboardLayout from './components/dashboard/DashboardLayout.jsx';
import { withdrawalAccountPlaceholder } from './data/dashboardContent';

// Dashboard pages are split out so buyers never download seller-only code.
const DashboardOverview = lazy(() => import('./pages/dashboard/DashboardOverview.jsx'));
const DashboardProducts = lazy(() => import('./pages/dashboard/DashboardProducts.jsx'));
const DashboardProductNew = lazy(() => import('./pages/dashboard/DashboardProductNew.jsx'));
const DashboardProductEdit = lazy(() => import('./pages/dashboard/DashboardProductEdit.jsx'));
const DashboardStore = lazy(() => import('./pages/dashboard/DashboardStore.jsx'));
const DashboardStoreEdit = lazy(() => import('./pages/dashboard/DashboardStoreEdit.jsx'));
const DashboardOrders = lazy(() => import('./pages/dashboard/DashboardOrders.jsx'));
const DashboardOrderDetail = lazy(() => import('./pages/dashboard/DashboardOrderDetail.jsx'));
const DashboardPayments = lazy(() => import('./pages/dashboard/DashboardPayments.jsx'));
const DashboardWithdraw = lazy(() => import('./pages/dashboard/DashboardWithdraw.jsx'));
const DashboardTransactionDetail = lazy(() => import('./pages/dashboard/DashboardTransactionDetail.jsx'));
const DashboardReviews = lazy(() => import('./pages/dashboard/DashboardReviews.jsx'));
const DashboardNotifications = lazy(() => import('./pages/dashboard/DashboardNotifications.jsx'));
const DashboardPlaceholder = lazy(() => import('./pages/dashboard/DashboardPlaceholder.jsx'));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <VerifyPromptProvider>
          <CartProvider>
            <Routes>
              <Route element={<RoleGate />}>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/services" element={<Services />} />
              <Route path="/store" element={<Store />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/blogs" element={<Blog />} />
              <Route path="/terms" element={<Legal doc={termsContent} />} />
              <Route path="/privacy" element={<Legal doc={privacyContent} />} />
              <Route path="/refunds" element={<Legal doc={refundsContent} />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<SignUp />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              <Route element={<MarketplaceLayout />}>
                <Route path="/marketplace" element={<Marketplace />} />
                <Route path="/store/:slug" element={<StoreFront />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/checkout" element={<Checkout />} />
              </Route>

              {/* Signed-in users only. */}
              <Route element={<RequireAuth />}>
                <Route path="/welcome" element={<Welcome />} />
                {/* Identity checks (Yoti) are off for the beta; old links go home. */}
                <Route path="/verify" element={<HomeRedirect />} />

                {/* Buyer order history and the Paystack return page, in the marketplace layout. */}
                <Route element={<MarketplaceLayout />}>
                  <Route path="/orders" element={<Orders />} />
                  <Route path="/checkout/complete" element={<CheckoutComplete />} />
                </Route>

                {/* Seller-only area. Buyers are redirected to /marketplace by RequireRole. */}
                <Route element={<RequireRole role="seller" />}>
                  <Route path="/dashboard" element={<DashboardLayout />}>
                    <Route index element={<DashboardOverview />} />
                    <Route path="store" element={<DashboardStore />} />
                    <Route path="store/edit" element={<DashboardStoreEdit />} />
                    <Route path="orders" element={<DashboardOrders />} />
                    <Route path="orders/:orderId" element={<DashboardOrderDetail />} />
                    <Route path="payments" element={<DashboardPayments />} />
                    <Route path="payments/withdraw" element={<DashboardWithdraw />} />
                    <Route path="payments/transactions/:id" element={<DashboardTransactionDetail />} />
                    <Route
                      path="payments/account"
                      element={<DashboardPlaceholder title={withdrawalAccountPlaceholder} />}
                    />
                    <Route path="reviews" element={<DashboardReviews />} />
                    <Route path="notifications" element={<DashboardNotifications />} />
                    <Route path="products" element={<DashboardProducts />} />
                    <Route path="products/new" element={<DashboardProductNew />} />
                    <Route path="products/:id/edit" element={<DashboardProductEdit />} />
                  </Route>
                </Route>
              </Route>
              </Route>
            </Routes>
          </CartProvider>
        </VerifyPromptProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
