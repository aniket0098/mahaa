"""ORM models. Import them here so Alembic autogenerate sees them.

``alembic/env.py`` imports this module for its side effect: every model below
registers itself on ``Base.metadata``. A model defined in its own module but
missing from the ``__all__`` list below is invisible to autogenerate, which is
the usual reason a migration "misses" a table that plainly exists in the code.

The import order is dependency order (``users`` before the rows that point at
it) purely for readability; SQLAlchemy resolves string-based relationships
regardless.
"""

from __future__ import annotations

from app.db.base import Base
from app.models.achievements import Achievement
from app.models.application import Application, ApplicationHistory, Interview
from app.models.calls import Call
from app.models.career import (
    Company,
    CompanyMember,
    Institution,
    Opportunity,
    OpportunityRequirement,
    Program,
)
from app.models.certifications import Certification
from app.models.connections import Connection
from app.models.education import Education
from app.models.enums import (
    AchievementCategory,
    CallMode,
    CallStatus,
    CompanyMemberRole,
    CompanyMemberStatus,
    CompanySize,
    CompanyStatus,
    CompPeriod,
    ConnectionStatus,
    ConversationKind,
    ConversationRole,
    CourseStatus,
    CourseVisibility,
    EducationLevel,
    EmploymentType,
    EnrollmentStatus,
    InstitutionStatus,
    LectureKind,
    LectureStatus,
    MediaKind,
    NotificationType,
    OpportunityStatus,
    OpportunityType,
    OpportunityVisibility,
    ApplicationStatus,
    PostCategory,
    PostKind,
    ProfileVisibility,
    RequirementKind,
    SkillLevel,
    StoryContentType,
    StoryPublisherKind,
    StoryStatus,
    UserRole,
    UserStatus,
    VerificationStatus,
    WorkMode,
)
from app.models.experience import Experience
from app.models.learning import Course, CourseLecture, CourseSection, Enrollment, LectureProgress
from app.models.learning import LectureComment, LectureLike, LectureUpload, LectureView
from app.models.media import STORAGE_KIND_DATABASE, MediaAsset
from app.models.learning import SavedItem
from app.models.messaging import (
    Conversation,
    ConversationMember,
    ConversationMemberEvent,
    Message,
    MessageReaction,
    PinnedMessage,
)
from app.models.notifications import Notification, UserDevice
from app.models.posts import Post, PostComment, PostLike, PostMedia
from app.models.profile import (
    Profile,
    ProfileLink,
    ProfilePreferences,
    ProfilePrivacy,
)
from app.models.projects import Project, ProjectSkill
from app.models.skills import Skill, UserSkill
from app.models.stories import Story, StoryView
from app.models.user import User
from app.models.cover_image import UserCoverImage
from app.models.award import UserAward
from app.models.language import UserLanguage

__all__ = [
    "Base",
    "Achievement",
    "AchievementCategory",
    "Application",
    "ApplicationHistory",
    "ApplicationStatus",
    "Interview",
    "Certification",
    "Company",
    "CompanyMember",
    "CompanyMemberRole",
    "CompanyMemberStatus",
    "CompanySize",
    "CompanyStatus",
    "CompPeriod",
    "Call",
    "CallMode",
    "CallStatus",
    "Connection",
    "ConnectionStatus",
    "Conversation",
    "ConversationMember",
    "ConversationMemberEvent",
    "ConversationKind",
    "ConversationRole",
    "Course",
    "CourseLecture",
    "CourseSection",
    "CourseStatus",
    "CourseVisibility",
    "Education",
    "EducationLevel",
    "EmploymentType",
    "Enrollment",
    "EnrollmentStatus",
    "Experience",
    "Institution",
    "InstitutionStatus",
    "LectureKind",
    "LectureProgress",
    "LectureStatus",
    "LectureUpload",
    "LectureLike",
    "LectureComment",
    "LectureView",
    "Message",
    "MessageReaction",
    "PinnedMessage",
    "MediaAsset",
    "MediaKind",
    "STORAGE_KIND_DATABASE",
    "Notification",
    "UserDevice",
    "NotificationType",
    "Opportunity",
    "OpportunityRequirement",
    "OpportunityStatus",
    "OpportunityType",
    "OpportunityVisibility",
    "Post",
    "PostCategory",
    "PostComment",
    "PostKind",
    "PostLike",
    "PostMedia",
    "Profile",
    "ProfileLink",
    "ProfilePreferences",
    "ProfilePrivacy",
    "ProfileVisibility",
    "Program",
    "Project",
    "ProjectSkill",
    "RequirementKind",
    "Skill",
    "SkillLevel",
    "Story",
    "StoryContentType",
    "StoryPublisherKind",
    "StoryStatus",
    "StoryView",
    "User",
    "UserRole",
    "UserSkill",
    "UserStatus",
    "VerificationStatus",
    "SavedItem",
    "WorkMode",
    "UserCoverImage",
    "UserAward",
    "UserLanguage",
]
