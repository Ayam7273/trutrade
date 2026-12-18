import PageHeader from '../PageHeader.jsx';
import BalanceStats from './BalanceStats.jsx';
import EarningsOverview from './EarningsOverview.jsx';
import WithdrawalSummary from './WithdrawalSummary.jsx';
import WithdrawalAccount from './WithdrawalAccount.jsx';
import TransactionsList from './TransactionsList.jsx';
import { paymentsPageContent as content } from '../../../data/dashboardContent';
import { PAYOUT_SPEED_HOURS, useBalances, useEarningsSeries, usePaymentsStatus, useTransactions, useWithdrawal } from '../../../lib/paymentsApi';
import styles from './Payments.module.css';

export default function Payments() {
  const balances = useBalances();
  const transactions = useTransactions();
  const withdrawal = useWithdrawal();
  const earnings = useEarningsSeries();
  const status = usePaymentsStatus();

  return (
    <div className={styles.page}>
      <PageHeader title={content.title} subtitle={content.subtitle} />
      {status === 'error' && <p role="alert">{content.loadError}</p>}
      <BalanceStats balances={balances} />

      <div className={styles.row}>
        <EarningsOverview series={earnings} payoutSpeedHours={PAYOUT_SPEED_HOURS} />
        <div className={styles.column}>
          <WithdrawalSummary withdrawal={withdrawal} />
          <WithdrawalAccount account={withdrawal.account} />
        </div>
      </div>

      <TransactionsList transactions={transactions} />
    </div>
  );
}
