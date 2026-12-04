-- Demo data for the FIRST user who signs up. Run AFTER you create an account in the app.
-- Handy for a demo where judges see a populated dashboard instantly.
do $$
declare uid uuid := (select id from auth.users order by created_at limit 1);
declare acc uuid;
begin
  if uid is null then raise notice 'Sign up first, then run this.'; return; end if;

  insert into public.accounts (user_id, name, type, balance) values (uid, 'HDFC Savings', 'bank', 842300) returning id into acc;

  insert into public.transactions (user_id, account_id, date, merchant, category, amount, status) values
    (uid, acc, current_date - 1,  'AWS India',            'Cloud',    -8420,  'cleared'),
    (uid, acc, current_date - 1,  'Client — Stroke LLC',  'Revenue',  125000, 'cleared'),
    (uid, acc, current_date - 2,  'Swiggy',               'Food',     -2310,  'pending'),
    (uid, acc, current_date - 3,  'Razorpay payout',      'Revenue',  48250,  'cleared'),
    (uid, acc, current_date - 4,  'Unknown wallet 0xA3F', 'Transfer', -99000, 'flagged'),
    (uid, acc, current_date - 5,  'Figma',                'SaaS',     -1650,  'cleared'),
    (uid, acc, current_date - 8,  'Uber',                 'Transport',-640,   'cleared'),
    (uid, acc, current_date - 12, 'Rent — Nov',           'Rent',     -18000, 'cleared'),
    (uid, acc, current_date - 15, 'Zerodha SIP',          'Investment',-5000, 'cleared'),
    (uid, acc, current_date - 20, 'Electricity BESCOM',   'Bills',    -1890,  'cleared');

  insert into public.goals (user_id, title, target_amount, saved_amount, deadline) values
    (uid, 'Emergency fund', 300000, 216000, current_date + 120),
    (uid, 'Tax reserve',    80000,  36000,  current_date + 90);
end $$;
