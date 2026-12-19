import * as React from "react";

export interface TypoTableProps extends React.TableHTMLAttributes<HTMLTableElement> {
    containerClassName?: string;
}

export interface TypoTableHeaderProps extends React.HTMLAttributes<HTMLTableSectionElement> {}

export interface TypoTableBodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {}

export interface TypoTableFooterProps extends React.HTMLAttributes<HTMLTableSectionElement> {}

export interface TypoTableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {}

export interface TypoTableHeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {}

export interface TypoTableCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {}

export interface TypoTableCaptionProps extends React.HTMLAttributes<HTMLTableCaptionElement> {}

export const TypoTable = React.forwardRef<HTMLTableElement, TypoTableProps>(function TypoTable(
    { containerClassName = "", className = "", ...rest },
    ref
): React.ReactElement {
    return (
        <div className={joinClassNames("typo-table-scroll", containerClassName)}>
            <table ref={ref} className={joinClassNames("typo-table", className)} {...rest} />
        </div>
    );
});

export const TypoTableHeader = React.forwardRef<HTMLTableSectionElement, TypoTableHeaderProps>(
    function TypoTableHeader({ className = "", ...rest }, ref): React.ReactElement {
        return (
            <thead ref={ref} className={joinClassNames("typo-table-header", className)} {...rest} />
        );
    }
);

export const TypoTableBody = React.forwardRef<HTMLTableSectionElement, TypoTableBodyProps>(
    function TypoTableBody({ className = "", ...rest }, ref): React.ReactElement {
        return (
            <tbody ref={ref} className={joinClassNames("typo-table-body", className)} {...rest} />
        );
    }
);

export const TypoTableFooter = React.forwardRef<HTMLTableSectionElement, TypoTableFooterProps>(
    function TypoTableFooter({ className = "", ...rest }, ref): React.ReactElement {
        return (
            <tfoot ref={ref} className={joinClassNames("typo-table-footer", className)} {...rest} />
        );
    }
);

export const TypoTableRow = React.forwardRef<HTMLTableRowElement, TypoTableRowProps>(
    function TypoTableRow({ className = "", ...rest }, ref): React.ReactElement {
        return <tr ref={ref} className={joinClassNames("typo-table-row", className)} {...rest} />;
    }
);

export const TypoTableHead = React.forwardRef<HTMLTableCellElement, TypoTableHeadProps>(
    function TypoTableHead({ className = "", ...rest }, ref): React.ReactElement {
        return <th ref={ref} className={joinClassNames("typo-table-head", className)} {...rest} />;
    }
);

export const TypoTableCell = React.forwardRef<HTMLTableCellElement, TypoTableCellProps>(
    function TypoTableCell({ className = "", ...rest }, ref): React.ReactElement {
        return <td ref={ref} className={joinClassNames("typo-table-cell", className)} {...rest} />;
    }
);

export const TypoTableCaption = React.forwardRef<HTMLTableCaptionElement, TypoTableCaptionProps>(
    function TypoTableCaption({ className = "", ...rest }, ref): React.ReactElement {
        return (
            <caption
                ref={ref}
                className={joinClassNames("typo-caption", "typo-table-caption", className)}
                {...rest}
            />
        );
    }
);

function joinClassNames(...values: Array<string | undefined>): string {
    return values.filter(Boolean).join(" ");
}
