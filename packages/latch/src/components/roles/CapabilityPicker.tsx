import React from 'react';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Multiselect from '@splunk/react-ui/Multiselect';

import { allCapabilities, capabilityDescription } from '../../services/rolesService';

interface CapabilityPickerProps {
    label: string;
    values: string[];
    onChange: (values: string[]) => void;
    /** Capabilities that can't be picked, with the reason shown (e.g. "inherited from user"). */
    locked?: Map<string, string>;
}

/** A searchable multi-select of every Splunk capability, with descriptions. */
function CapabilityPicker({ label, values, onChange, locked }: CapabilityPickerProps): React.JSX.Element {
    return (
        <ControlGroup label={label} labelPosition="top">
            <Multiselect
                values={values}
                onChange={(_event, data) => onChange(data.values.map(String))}
                filter
                placeholder="Search capabilities"
            >
                {allCapabilities.map((capability) => {
                    const reason = locked?.get(capability);
                    return (
                        <Multiselect.Option
                            key={capability}
                            label={capability}
                            value={capability}
                            description={reason ? `Already ${reason}` : capabilityDescription.get(capability)}
                            disabled={reason ? 'dimmed' : undefined}
                        />
                    );
                })}
            </Multiselect>
        </ControlGroup>
    );
}

export default CapabilityPicker;
