from datetime import date
from decimal import Decimal

from app.services.analytics_service import (
    add_cycle,
    analytics,
    annual_estimate,
    monthly_equivalent,
    monthly_spend_history,
    next_renewal,
)


def subscription(**changes):
    item = {
        'subscription_id': 'S1',
        'name': 'Example',
        'category': 'Software',
        'amount': '120',
        'billing_cycle': 'Yearly',
        'start_date': '2026-01-01',
        'next_payment_date': '2026-01-31',
        'last_reviewed_date': '2026-01-01',
        'status': 'Active',
    }
    item.update(changes)
    return item


def test_all_supported_cycles_have_correct_estimates():
    assert monthly_equivalent(subscription(amount=10, billing_cycle='Monthly')) == Decimal('10')
    assert monthly_equivalent(subscription(amount=30, billing_cycle='Quarterly')) == Decimal('10')
    assert monthly_equivalent(subscription(amount=60, billing_cycle='Half-yearly')) == Decimal('10')
    assert monthly_equivalent(subscription(amount=120, billing_cycle='Yearly')) == Decimal('10')
    assert annual_estimate(subscription(amount=60, billing_cycle='Half-yearly')) == Decimal('120')


def test_cycle_addition_clamps_month_end_without_skipping_months():
    assert add_cycle(date(2026, 1, 31), 'Monthly') == date(2026, 2, 28)
    assert add_cycle(date(2026, 8, 31), 'Half-yearly') == date(2027, 2, 28)


def test_next_renewal_rolls_schedule_forward_from_past_date():
    item = subscription(billing_cycle='Quarterly', next_payment_date='2026-01-31')
    assert next_renewal(item, date(2026, 8, 1)) == date(2026, 10, 30)


def test_analytics_excludes_paused_and_cancelled_and_marks_review_candidates():
    items = [
        subscription(amount=10, billing_cycle='Monthly', last_reviewed_date='2026-01-01'),
        subscription(subscription_id='S2', amount=100, billing_cycle='Yearly', status='Paused'),
        subscription(subscription_id='S3', amount=50, billing_cycle='Half-yearly', status='Cancelled'),
        subscription(subscription_id='S4', name='Example!', amount=20, billing_cycle='Monthly',
                     last_reviewed_date='2025-01-01'),
    ]
    result = analytics(items, date(2026, 4, 1))
    assert result['monthly_estimate'] == Decimal('30')
    assert result['annual_estimate'] == Decimal('360')
    assert result['potential_annual_savings'] == Decimal('360')
    assert len(result['duplicate_groups']) == 1
    assert {item['subscription_id'] for item in result['duplicate_groups'][0]} == {'S1', 'S4'}


def test_analytics_keeps_currency_estimates_and_history_separate():
    items = [
        subscription(
            amount=12,
            billing_cycle='Monthly',
            start_date='2026-01-01',
            currency='INR',
        ),
        subscription(
            subscription_id='S2',
            amount=5,
            billing_cycle='Monthly',
            start_date='2026-01-01',
            currency='USD',
        ),
    ]

    result = analytics(items, date(2026, 4, 20))

    assert result['monthly_estimate_by_currency'] == {
        'INR': Decimal('12'),
        'USD': Decimal('5'),
    }
    assert result['monthly_spend_history_by_currency'][-1] == {
        'month': 'Apr',
        'INR': Decimal('12'),
        'USD': Decimal('5'),
    }
    assert result['category_monthly_estimates_by_currency'] == {
        'INR': {'Software': Decimal('12')},
        'USD': {'Software': Decimal('5')},
    }


def test_status_change_only_affects_current_and_later_months():
    item = subscription(
        amount=10,
        billing_cycle='Monthly',
        start_date='2025-12-01',
        status='Paused',
    )
    history = [{
        'subscription_id': 'S1',
        'from_status': 'Active',
        'to_status': 'Paused',
        'changed_at': '2026-04-15T12:00:00+00:00',
    }]

    trend = monthly_spend_history([item], history, date(2026, 4, 20))

    assert [month['amount'] for month in trend] == [
        Decimal('0'), Decimal('10'), Decimal('10'),
        Decimal('10'), Decimal('10'), Decimal('0'),
    ]


def test_existing_paused_subscription_keeps_estimated_past_spend():
    item = subscription(
        amount=10,
        billing_cycle='Monthly',
        start_date='2026-01-01',
        status='Paused',
    )

    trend = monthly_spend_history([item], [], date(2026, 4, 20))

    assert [month['amount'] for month in trend] == [
        Decimal('0'), Decimal('0'), Decimal('10'),
        Decimal('10'), Decimal('10'), Decimal('0'),
    ]
