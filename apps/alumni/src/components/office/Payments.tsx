import PaymentsDesk from '@campus/ui/payments/PaymentsDesk';
import Head from './Head';

export default function Payments() {
  return (
    <>
      <Head title="Payments" body="Tickets, memberships and gifts, paid into your college’s own Razorpay account." />
      <PaymentsDesk path="/api/office/payments" purposes={['event', 'dues', 'gift']} sells={[['event', 'tickets'], ['dues', 'memberships']]} empty="What people pay for tickets, memberships and gifts shows up here, with receipts." />
    </>
  );
}
