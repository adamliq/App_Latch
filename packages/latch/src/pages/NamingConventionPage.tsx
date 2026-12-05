import React from 'react';

import NameValidator from '../components/naming/NameValidator';
import StaticContentPage from './StaticContentPage';

/** The naming convention: upstream's reference content, with its name validator in place. */
function NamingConventionPage(): React.JSX.Element {
    return <StaticContentPage pageKey="refNamingConvention" slots={{ namingValidationResult: <NameValidator /> }} />;
}

export default NamingConventionPage;
