import React from 'react';

interface AccessRestrictedProps {
  title?: string;
  message?: string;
}

export const AccessRestricted: React.FC<AccessRestrictedProps> = ({
  title = 'Access Restricted',
  message = 'You do not have permission to access this section. Please contact your administrator if you believe this is an error.'
}) => {
  return (
    <div className="page-inner access-restricted">
      <div className="access-restricted__icon">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
      </div>
      <h2 className="access-restricted__title">{title}</h2>
      <p className="access-restricted__msg">
        {message}
      </p>
    </div>
  );
};
