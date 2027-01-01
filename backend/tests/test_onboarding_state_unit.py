"""Onboarding completion rules that do not need a database connection."""

from types import SimpleNamespace

from app.models.enums import UserRole
from app.schemas.onboarding import OnboardingState
from app.services.completeness import ProfileCounts
from app.services.onboarding import build_state


def test_candidate_optional_profile_fields_do_not_hold_home() -> None:
    state = build_state(
        SimpleNamespace(role=UserRole.CANDIDATE),
        ProfileCounts(
            has_headline=True,
            has_summary=True,
            has_location=True,
            education=1,
            skills=0,
            has_avatar=False,
        ),
    )

    assert state.state is OnboardingState.COMPLETED
    assert state.next_step is None


def test_candidate_can_open_home_with_an_empty_profile() -> None:
    state = build_state(
        SimpleNamespace(role=UserRole.CANDIDATE),
        ProfileCounts(),
    )

    assert state.state is OnboardingState.COMPLETED
    assert state.next_step is None
    assert all(not step.required for step in state.steps)


def test_employer_with_a_real_company_can_finish_without_optional_profile_data() -> None:
    state = build_state(
        SimpleNamespace(role=UserRole.EMPLOYER),
        ProfileCounts(companies=1, has_avatar=False),
    )

    assert state.state is OnboardingState.COMPLETED
    assert state.next_step is None


def test_college_needs_a_real_institution_and_program() -> None:
    midway = build_state(
        SimpleNamespace(role=UserRole.COLLEGE),
        ProfileCounts(institutions=1, programs=0, has_avatar=False),
    )
    complete = build_state(
        SimpleNamespace(role=UserRole.COLLEGE),
        ProfileCounts(institutions=1, programs=1, has_avatar=False),
    )

    assert midway.state is OnboardingState.IN_PROGRESS
    assert midway.next_step == "programs"
    assert complete.state is OnboardingState.COMPLETED
    assert complete.next_step is None
